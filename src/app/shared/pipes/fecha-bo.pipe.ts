import { Pipe, PipeTransform } from '@angular/core';
import { formatFechaBo } from '../../core/utils/date-bo.util';

@Pipe({ name: 'fechaBo', standalone: true })
export class FechaBoPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return formatFechaBo(value);
  }
}
