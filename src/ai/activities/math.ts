import { mathProblemLimit, mathRanges, mathTopics } from '../../../ai-service/contracts/math';
import type { FormField } from '../DynamicForm';

export const mathFields: readonly FormField[] = [
  { name: 'topic', label: 'Topic', type: 'select', initial: 'addition', options: mathTopics },
  { name: 'max', label: 'Number range', type: 'select', initial: '20', options: mathRanges.map((max) => ({ value: String(max), label: `Up to ${max}` })) },
  { name: 'problemCount', label: 'Number of problems', type: 'number', initial: '6', min: 1, max: mathProblemLimit }
];
