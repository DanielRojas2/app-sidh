import { Injectable } from '@angular/core';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ParsedEstadisticaSheet } from '../utils/estadistica-sheet.util';

/**
 * Genera el PDF oficial dinámico de "ESTADÍSTICAS HOTELERAS":
 * - La matriz crece únicamente con los países y días que registraron movimiento.
 * - La Sección C incluye todos los tipos de habitación reales del establecimiento (incluyendo tipos extra).
 * - Muestra el número de formulario ingresado por el usuario y se abre en una nueva ventana.
 */
@Injectable({ providedIn: 'root' })
export class EstadisticaHoteleraPdfService {
  async abrirPdf(sheet: ParsedEstadisticaSheet): Promise<void> {
    const useLegal = sheet.columnas.length > 10;
    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: useLegal ? 'legal' : 'letter',
    });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 9;
    const navy: [number, number, number] = [30, 58, 95];
    const burgundy: [number, number, number] = [88, 9, 16];
    const redFolio: [number, number, number] = [185, 28, 28];

    const logo = await this.loadImage('images/logos/culturas-circular-240.png');
    if (logo) {
      doc.addImage(logo, 'PNG', margin, 6, 13, 13);
    }

    // Encabezado superior
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...navy);
    doc.text('CÁMARA DEPARTAMENTAL', margin + 15.5, 10);
    doc.text('DE HOTELERÍA - ORURO', margin + 15.5, 14);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text('GOBIERNO AUTÓNOMO DEPARTAMENTAL DE ORURO · SIDH', margin + 15.5, 17.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(...navy);
    doc.text('ESTADÍSTICAS HOTELERAS', pageW / 2, 14, { align: 'center' });

    doc.setFontSize(12);
    doc.setTextColor(...redFolio);
    doc.text(sheet.numeroFormulario, pageW - margin, 13.5, { align: 'right' });

    // Secciones A, B y C
    const tiposRows = Math.ceil(sheet.seccionC.tipos.length / 2);
    const boxH = Math.max(24, 13 + tiposRows * 3.8);
    const boxY = 21;
    const usableW = pageW - margin * 2;
    const gap = 3.5;
    const wA = usableW * 0.36;
    const wB = usableW * 0.25;
    const wC = usableW - wA - wB - gap * 2;

    const xA = margin;
    const xB = xA + wA + gap;
    const xC = xB + wB + gap;

    this.drawSectionBox(doc, xA, boxY, wA, boxH, 'A', navy);
    this.drawSectionBox(doc, xB, boxY, wB, boxH, 'B', navy);
    this.drawSectionBox(doc, xC, boxY, wC, boxH, 'C', navy);

    // Sección A
    doc.setFontSize(7.4);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.text('Mes:', xA + 4, boxY + 5);
    doc.setFont('helvetica', 'normal');
    doc.text(sheet.seccionA.mes, xA + 12, boxY + 5);

    doc.setFont('helvetica', 'bold');
    doc.text('Año:', xA + wA * 0.55, boxY + 5);
    doc.setFont('helvetica', 'normal');
    doc.text(String(sheet.seccionA.anio), xA + wA * 0.55 + 8, boxY + 5);

    doc.setFont('helvetica', 'bold');
    doc.text('Ciudad:', xA + 4, boxY + 9.2);
    doc.setFont('helvetica', 'normal');
    doc.text(sheet.seccionA.ciudad, xA + 16, boxY + 9.2);

    doc.setFont('helvetica', 'bold');
    doc.text('Establecimiento:', xA + 4, boxY + 13.4);
    doc.setFont('helvetica', 'normal');
    doc.text(sheet.seccionA.nombre.slice(0, 42), xA + 27, boxY + 13.4);

    doc.setFont('helvetica', 'bold');
    doc.text('Dirección:', xA + 4, boxY + 17.6);
    doc.setFont('helvetica', 'normal');
    doc.text((sheet.seccionA.direccion || '—').slice(0, 48), xA + 19, boxY + 17.6);

    doc.setFont('helvetica', 'bold');
    doc.text('Categoría:', xA + 4, boxY + 21.8);
    doc.setFont('helvetica', 'normal');
    doc.text(sheet.seccionA.categoria || '—', xA + 19, boxY + 21.8);

    // Sección B
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...navy);
    doc.text('PERSONAL DEL ESTABLECIMIENTO', xB + 4.5, boxY + 5);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'normal');
    doc.text('Permanentes:', xB + 4.5, boxY + 10.5);
    doc.text(String(sheet.seccionB.permanentes || '—'), xB + wB - 4, boxY + 10.5, { align: 'right' });

    doc.text('Eventuales:', xB + 4.5, boxY + 15);
    doc.text(String(sheet.seccionB.eventuales || '—'), xB + wB - 4, boxY + 15, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.text('Total Empleados:', xB + 4.5, boxY + 20.5);
    doc.setTextColor(...burgundy);
    doc.text(String(sheet.seccionB.total), xB + wB - 4, boxY + 20.5, { align: 'right' });

    // Sección C (dinámica: todos los tipos de habitación del establecimiento)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...navy);
    doc.text('HABITACIONES DEL ESTABLECIMIENTO', xC + 4.5, boxY + 5);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'normal');

    const midC = xC + wC * 0.5;
    sheet.seccionC.tipos.forEach((hab, idx) => {
      const colLeft = idx % 2 === 0;
      const rowIdx = Math.floor(idx / 2);
      const tx = colLeft ? xC + 4.5 : midC + 2;
      const ty = boxY + 9.2 + rowIdx * 3.7;
      doc.text(`${hab.tipo.slice(0, 20)}: ${hab.cantidad}`, tx, ty);
    });

    doc.setFont('helvetica', 'bold');
    const bottomC = boxY + boxH - 3;
    doc.text(`Total Habitaciones: ${sheet.seccionC.totalHabitaciones}`, xC + 4.5, bottomC);
    doc.text(`Total Plazas (Camas): ${sheet.seccionC.totalPlazas}`, midC + 2, bottomC);

    // Matriz Dinámica (solo países y días con movimiento real)
    let afterMatrixY = boxY + boxH + 6;
    if (sheet.columnas.length > 0 && sheet.filasDias.length > 0) {
      const headRow1: Array<{ content: string; colSpan?: number; styles?: Record<string, unknown> }> = [
        { content: 'NACIONALIDAD', styles: { halign: 'center', fillColor: navy, textColor: 255 } },
        ...sheet.columnas.map((col) => ({
          content: col.label,
          colSpan: 2,
          styles: {
            halign: 'center',
            fillColor: burgundy,
            textColor: 255,
            fontSize: useLegal ? 6 : 7.5,
          },
        })),
      ];

      const headRow2: string[] = [
        'DÍAS',
        ...sheet.columnas.flatMap(() => ['I', 'P']),
      ];

      const bodyRows: string[][] = sheet.filasDias.map((f) => [
        String(f.dia),
        ...f.celdas.flatMap((c) => [c.i ? String(c.i) : '', c.p ? String(c.p) : '']),
      ]);

      const footRow: string[] = [
        'TOTALES',
        ...sheet.columnas.flatMap((c) => [
          c.totalI ? String(c.totalI) : '',
          c.totalP ? String(c.totalP) : '',
        ]),
      ];

      autoTable(doc, {
        startY: boxY + boxH + 4,
        margin: { left: margin, right: margin },
        theme: 'grid',
        head: [headRow1, headRow2],
        body: bodyRows,
        foot: [footRow],
        styles: {
          fontSize: useLegal ? 6.5 : 8,
          cellPadding: useLegal ? 1.2 : 1.8,
          halign: 'center',
          valign: 'middle',
          lineColor: [148, 163, 184],
          lineWidth: 0.2,
          textColor: [15, 23, 42],
        },
        headStyles: {
          fillColor: [241, 245, 249],
          textColor: navy,
          fontStyle: 'bold',
        },
        footStyles: {
          fillColor: [241, 245, 249],
          textColor: burgundy,
          fontStyle: 'bold',
        },
        columnStyles: {
          0: { cellWidth: 20, fontStyle: 'bold', fillColor: [248, 250, 252] },
        },
        didParseCell: (data) => {
          if (data.section === 'body' && data.column.index > 0 && data.cell.raw) {
            const isI = data.column.index % 2 === 1;
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.fillColor = isI ? [254, 242, 242] : [239, 246, 255];
            data.cell.styles.textColor = isI ? burgundy : [29, 78, 216];
          }
        },
      });

      afterMatrixY =
        (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ??
        afterMatrixY;
    } else {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(
        'Sin movimientos de huéspedes registrados en las Partes Diarias de este período.',
        pageW / 2,
        afterMatrixY + 6,
        { align: 'center' }
      );
      afterMatrixY += 14;
    }

    // Si no cabe el pie en la página actual, abrir nueva página
    let footerY = afterMatrixY + 6;
    if (footerY + 28 > pageH - 6) {
      doc.addPage();
      footerY = 16;
    }

    // Referencias izquierda
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...navy);
    doc.text('REFERENCIAS:', margin, footerY + 3);
    doc.setFont('helvetica', 'normal');
    doc.text('I = INGRESO (ENTRADA)', margin + 21, footerY + 3);
    doc.text('P = PERMANENTES (PERNOCTACIÓN)', margin + 21, footerY + 7);

    doc.setFontSize(6.2);
    doc.setTextColor(71, 85, 105);
    const legalNote = doc.splitTextToSize(
      'ESTE FORMULARIO DEBE SER ENTREGADO A LA REPRESENTACIÓN REGIONAL DE LA SECRETARÍA NACIONAL DE TURISMO ANTES DEL DÍA 6 DEL MES SIGUIENTE.',
      76
    );
    doc.text(legalNote, margin, footerY + 12.5);

    // Firmas centro
    const sigY = footerY + 21;
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.25);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(71, 85, 105);

    const resumenW = 78;
    const centerStart = margin + 82;
    const centerEnd = pageW - margin - resumenW - 6;
    const slotW = Math.max(28, (centerEnd - centerStart - 8) / 3);
    const labels = [
      'SELLO DEL ESTABLECIMIENTO',
      'PERSONAL RESPONSABLE',
      'FECHA DE RECEPCIÓN Y SELLO',
    ];
    labels.forEach((lbl, idx) => {
      const sx = centerStart + idx * (slotW + 4);
      doc.line(sx, sigY, sx + slotW, sigY);
      doc.text(lbl, sx + slotW / 2, sigY + 3.5, { align: 'center' });
    });

    // Cuadro RESUMEN derecha
    autoTable(doc, {
      startY: footerY,
      margin: { left: pageW - margin - resumenW, right: margin },
      tableWidth: resumenW,
      theme: 'grid',
      head: [['RESUMEN', 'NALS.', 'EXTR.', 'TOTAL']],
      body: [
        [
          'INGRESO',
          String(sheet.resumen.nalsIngreso),
          String(sheet.resumen.extrIngreso),
          String(sheet.resumen.totalIngreso),
        ],
        [
          'PERMANENCIA',
          String(sheet.resumen.nalsPermanencia),
          String(sheet.resumen.extrPermanencia),
          String(sheet.resumen.totalPermanencia),
        ],
        [
          'TOTAL',
          String(sheet.resumen.nalsTotal),
          String(sheet.resumen.extrTotal),
          String(sheet.resumen.granTotal),
        ],
      ],
      styles: {
        fontSize: 7.2,
        cellPadding: 1.5,
        halign: 'center',
        lineColor: [100, 116, 139],
        lineWidth: 0.2,
      },
      headStyles: { fillColor: navy, textColor: 255, fontStyle: 'bold' },
      columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } },
      didParseCell: (data) => {
        if (data.section === 'body' && data.row.index === 2) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = [253, 242, 244];
          if (data.column.index === 3) {
            data.cell.styles.textColor = burgundy;
          }
        }
      },
    });

    const blobUrl = URL.createObjectURL(doc.output('blob'));
    const opened = window.open(blobUrl, '_blank', 'noopener,noreferrer');
    if (!opened) {
      doc.save(`Estadisticas_Hoteleras_${sheet.seccionA.anio}_${sheet.seccionA.mes}.pdf`);
      URL.revokeObjectURL(blobUrl);
    } else {
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    }
  }

  private drawSectionBox(
    doc: jsPDF,
    x: number,
    y: number,
    w: number,
    h: number,
    letter: string,
    color: [number, number, number]
  ): void {
    doc.setDrawColor(148, 163, 184);
    doc.setFillColor(248, 250, 252);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, w, h, 1.5, 1.5, 'FD');

    doc.setFillColor(...color);
    doc.circle(x + 1, y + 1, 2.7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.text(letter, x + 1, y + 2.1, { align: 'center' });
  }

  private async loadImage(url: string): Promise<string | null> {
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
