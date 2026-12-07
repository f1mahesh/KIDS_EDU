import type { FormField } from '../DynamicForm';
import { colouringLimits, colouringModes } from '../../../ai-service/contracts/colouring';

export const colouringFields: readonly FormField[] = [
  { name: 'age', label: 'Child’s age', type: 'number', initial: '5', min: colouringLimits.ageMin, max: colouringLimits.ageMax },
  { name: 'type', label: 'Activity type', type: 'select', initial: 'full', options: colouringModes },
  {
    name: 'objects', label: 'What should be in the picture?', type: 'text', initial: '',
    maxLength: colouringLimits.objects, placeholder: 'A car on a winding road', required: true
  },
  { name: 'count', label: 'Pictures per activity type', type: 'number', initial: '1', min: 1, max: colouringLimits.countMax },
  {
    name: 'instructions', label: 'Additional instructions (optional)', type: 'textarea', initial: '',
    maxLength: colouringLimits.instructions, placeholder: 'Leave one wheel unfinished for the child to draw.'
  }
];
