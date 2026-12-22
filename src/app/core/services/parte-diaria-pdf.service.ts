import { Injectable } from '@angular/core';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Establecimiento,
  ResumenDiario,
} from '../models/sidh.models';
import { formatFechaBo } from '../utils/date-bo.util';

export interface PdfReportContext {
  resumen: ResumenDiario;
  establecimiento?: Establecimiento | null;
  establecimientoNombre: string;
  tipoEstablecimiento?: string;
  categoria?: string;
  resolvePieza: (id?: number | null) => string;
  resolveNacionalidad: (id?: number | null) => string;
  resolveProfesion: (id?: number | null) => string;
  respaldoImageDataUrl?: string | null;
}

/**
 * Generador dinámico y vectorial de Reporte Oficial de Parte Diaria en PDF (jsPDF + autoTable).
 */
@Injectable({ providedIn: 'root' })
export class ParteDiariaPdfService {
  async generarYDescargar(ctx: PdfReportContext): Promise<void> {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 12;

    const primary: [number, number, number] = [88, 9, 16]; // Guindo Oruro
    const textDark: [number, number, number] = [24, 24, 27];
    const textMuted: [number, number, number] = [100, 116, 139];

    // Cargar imágenes institucionales (Escudo de Oruro + Logo Culturas)
    const [escudoData, logoData] = await Promise.all([
      this.loadImageAsDataUrl('images/escudos/ESCUDO-LETRAS-NEGRAS.png'),
      this.loadImageAsDataUrl('images/logos/culturas-circular-240.png'),
    ]);

    // --- MEMBRETE INSTITUCIONAL ---
    if (escudoData) {
      doc.addImage(escudoData, 'PNG', margin, 8, 18, 22);
    }
    if (logoData) {
      doc.addImage(logoData, 'PNG', pageW - margin - 20, 9, 20, 20);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...textMuted);
    doc.text('GOBIERNO AUTÓNOMO DEPARTAMENTAL DE ORURO', pageW / 2, 13, { align: 'center' });

    doc.setFontSize(9);
    doc.text('SECRETARÍA DEPARTAMENTAL DE CULTURA Y TURISMO', pageW / 2, 18, { align: 'center' });

    doc.setFontSize(13.5);
    doc.setTextColor(...primary);
    doc.text('PARTE DIARIA DE MOVIMIENTO DE HOSPEDAJE — SIDH', pageW / 2, 25, { align: 'center' });

    doc.setDrawColor(...primary);
    doc.setLineWidth(0.7);
    doc.line(margin, 32, pageW - margin, 32);

    // --- FICHA DEL ESTABLECIMIENTO Y JORNADA ---
    const fechaBo = formatFechaBo(ctx.resumen.fecha);
    const est = ctx.establecimiento;
    const tipoCat = [ctx.tipoEstablecimiento, ctx.categoria].filter(Boolean).join(' · ') || '—';

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(margin, 35, pageW - margin * 2, 19, 2, 2, 'FD');

    doc.setFontSize(8.5);
    doc.setTextColor(...textDark);

    // Fila 1 de la ficha
    doc.setFont('helvetica', 'bold');
    doc.text('Establecimiento:', margin + 3, 41);
    doc.setFont('helvetica', 'normal');
    doc.text(ctx.establecimientoNombre, margin + 31, 41);

    doc.setFont('helvetica', 'bold');
    doc.text('Tipo / Categoría:', pageW * 0.44, 41);
    doc.setFont('helvetica', 'normal');
    doc.text(tipoCat, pageW * 0.44 + 28, 41);

    doc.setFont('helvetica', 'bold');
    doc.text('Fecha:', pageW - margin - 46, 41);
    doc.setFont('helvetica', 'normal');
    doc.text(fechaBo, pageW - margin - 33, 41);

    // Fila 2 de la ficha
    doc.setFont('helvetica', 'bold');
    doc.text('Dirección:', margin + 3, 47);
    doc.setFont('helvetica', 'normal');
    doc.text(est?.direccion ?? '—', margin + 21, 47);

    doc.setFont('helvetica', 'bold');
    doc.text('Contacto:', pageW * 0.56, 47);
    doc.setFont('helvetica', 'normal');
    doc.text(est?.contacto ?? '—', pageW * 0.56 + 17, 47);

    // Fila 3: Resumen de contadores
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...primary);
    const resumenTexto = ctx.resumen.sin_movimiento
      ? 'DECLARACIÓN: SIN MOVIMIENTO (S/M)'
      : `Llegaron: ${ctx.resumen.llegaron.length}   |   Salieron: ${ctx.resumen.salieron.length}   |   Permanecen: ${ctx.resumen.permanecen.length}`;
    doc.text(resumenTexto, margin + 3, 52);

    let currentY = 60;

    if (ctx.resumen.sin_movimiento) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(...textDark);
      doc.text('SIN MOVIMIENTO DE HUÉSPEDES (S/M)', pageW / 2, currentY + 8, { align: 'center' });
      currentY += 16;
    } else {
      // --- TABLA 1: INGRESOS (LLEGARON) ---
      currentY = this.addSectionTitle(doc, '1. INGRESOS (LLEGARON)', currentY, margin, primary);
      autoTable(doc, {
        startY: currentY,
        margin: { left: margin, right: margin },
        head: [[
          'N°',
          'Hora',
          'Pieza',
          'Nombre Completo',
          'CI / Pasaporte',
          'Edad',
          'Estado Civil',
          'Nacionalidad',
          'Procedencia',
          'Profesión',
        ]],
        body:
          ctx.resumen.llegaron.length > 0
            ? ctx.resumen.llegaron.map((d, i) => [
                String(i + 1),
                d.hora_movimiento?.slice(0, 5) ?? '—',
                ctx.resolvePieza(d.id_habitacionestablecimiento),
                d.nombre_completo,
                d.nro_ci_pasaporte ?? '—',
                d.edad !== null && d.edad !== undefined ? String(d.edad) : '—',
                d.estado_civil ?? '—',
                ctx.resolveNacionalidad(d.id_nacionalidad),
                d.procedencia ?? '—',
                ctx.resolveProfesion(d.id_profesion),
              ])
            : [['—', '—', '—', 'Sin ingresos registrados', '—', '—', '—', '—', '—', '—']],
        styles: { fontSize: 7.8, cellPadding: 2, textColor: textDark },
        headStyles: { fillColor: primary, textColor: 255, fontStyle: 'bold', fontSize: 7.6 },
        alternateRowStyles: { fillColor: [248, 250, 252] },
      });
      currentY = this.getLastTableY(doc) + 7;

      // --- TABLA 2: SALIDAS (SALIERON) ---
      if (currentY > pageH - 42) {
        doc.addPage();
        currentY = 16;
      }
      currentY = this.addSectionTitle(doc, '2. SALIDAS (SALIERON)', currentY, margin, primary);
      autoTable(doc, {
        startY: currentY,
        margin: { left: margin, right: margin },
        head: [['N°', 'Hora', 'Pieza', 'Nombre Completo']],
        body:
          ctx.resumen.salieron.length > 0
            ? ctx.resumen.salieron.map((d, i) => [
                String(i + 1),
                d.hora_movimiento?.slice(0, 5) ?? '—',
                ctx.resolvePieza(d.id_habitacionestablecimiento),
                d.nombre_completo,
              ])
            : [['—', '—', '—', 'Sin salidas registradas']],
        styles: { fontSize: 8, cellPadding: 2, textColor: textDark },
        headStyles: { fillColor: [30, 64, 175], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 250, 252] },
      });
      currentY = this.getLastTableY(doc) + 7;

      // --- TABLA 3: PERMANECEN ---
      if (currentY > pageH - 42) {
        doc.addPage();
        currentY = 16;
      }
      currentY = this.addSectionTitle(doc, '3. PERMANECEN', currentY, margin, primary);
      autoTable(doc, {
        startY: currentY,
        margin: { left: margin, right: margin },
        head: [['N°', 'Pieza', 'Nombre Completo', 'Nacionalidad']],
        body:
          ctx.resumen.permanecen.length > 0
            ? ctx.resumen.permanecen.map((d, i) => [
                String(i + 1),
                ctx.resolvePieza(d.id_habitacionestablecimiento),
                d.nombre_completo,
                ctx.resolveNacionalidad(d.id_nacionalidad),
              ])
            : [['—', '—', 'Sin huéspedes en permanencia', '—']],
        styles: { fontSize: 8, cellPadding: 2, textColor: textDark },
        headStyles: { fillColor: [180, 83, 9], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 250, 252] },
      });
      currentY = this.getLastTableY(doc) + 7;
    }

    // --- OBSERVACIONES ---
    if (ctx.resumen.observaciones) {
      if (currentY > pageH - 35) {
        doc.addPage();
        currentY = 16;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...textDark);
      doc.text('Observaciones:', margin, currentY);
      doc.setFont('helvetica', 'normal');
      const obsLines = doc.splitTextToSize(ctx.resumen.observaciones, pageW - margin * 2 - 26);
      doc.text(obsLines, margin + 25, currentY);
      currentY += obsLines.length * 4.5 + 6;
    }

    // --- BLOQUE DE FIRMAS ---
    if (currentY > pageH - 32) {
      doc.addPage();
      currentY = 26;
    } else {
      currentY = Math.max(currentY + 10, pageH - 32);
    }

    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.35);
    const sigW = 72;
    const leftSigX = pageW * 0.25 - sigW / 2;
    const rightSigX = pageW * 0.75 - sigW / 2;

    doc.line(leftSigX, currentY, leftSigX + sigW, currentY);
    doc.line(rightSigX, currentY, rightSigX + sigW, currentY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...textMuted);
    doc.text('Responsable del Establecimiento', pageW * 0.25, currentY + 4.5, { align: 'center' });
    doc.text('Recepción / Verificación — SIDH Oruro', pageW * 0.75, currentY + 4.5, { align: 'center' });

    // --- ANEXO: IMAGEN DE RESPALDO FÍSICO (si está disponible) ---
    if (ctx.respaldoImageDataUrl) {
      doc.addPage('letter', 'portrait');
      const pW = doc.internal.pageSize.getWidth();
      const pH = doc.internal.pageSize.getHeight();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(...primary);
      doc.text(`ANEXO — RESPALDO FÍSICO (${fechaBo})`, pW / 2, 16, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...textMuted);
      doc.text(ctx.establecimientoNombre, pW / 2, 22, { align: 'center' });

      try {
        const format = ctx.respaldoImageDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
        doc.addImage(ctx.respaldoImageDataUrl, format, 15, 28, pW - 30, pH - 46, undefined, 'FAST');
      } catch {
        // Si la imagen no se pudo decodificar en el PDF, no interrumpir la descarga
      }
    }

    // --- NUMERACIÓN Y PIE DE PÁGINA EN TODAS LAS HOJAS ---
    const totalPages = doc.getNumberOfPages();
    const emittedAt = new Date().toLocaleString('es-BO', { timeZone: 'America/La_Paz' });
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      const w = doc.internal.pageSize.getWidth();
      const h = doc.internal.pageSize.getHeight();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...textMuted);
      doc.text(`Emitido el ${emittedAt} · SIDH Oruro`, margin, h - 7);
      doc.text(`Página ${i} de ${totalPages}`, w - margin, h - 7, { align: 'right' });
    }

    const blob = doc.output('blob');
    const blobUrl = URL.createObjectURL(blob);
    const opened = window.open(blobUrl, '_blank', 'noopener,noreferrer');

    if (!opened) {
      // Fallback si el navegador bloqueó ventanas emergentes
      const safeName = ctx.establecimientoNombre
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^A-Za-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
      doc.save(`Parte_Diaria_${safeName}_${ctx.resumen.fecha}.pdf`);
      URL.revokeObjectURL(blobUrl);
    } else {
      // Liberar el blob en memoria luego de un margen prudente
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    }
  }

  private addSectionTitle(
    doc: jsPDF,
    title: string,
    y: number,
    margin: number,
    color: [number, number, number]
  ): number {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...color);
    doc.text(title, margin, y);
    return y + 3;
  }

  private getLastTableY(doc: jsPDF): number {
    const internal = doc as unknown as { lastAutoTable?: { finalY?: number } };
    return internal.lastAutoTable?.finalY ?? 80;
  }

  private async loadImageAsDataUrl(url: string): Promise<string | null> {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const blob = await res.blob();
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('read error'));
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  }
}
