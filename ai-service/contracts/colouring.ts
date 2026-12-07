export const colouringLimits = { ageMin: 2, ageMax: 17, objects: 500, instructions: 1000, countMax: 4 };

export const colouringModes = [
  { value: 'full', label: 'Colour the picture' },
  { value: 'half', label: 'Complete the drawing' },
  { value: 'both', label: 'Both activities' }
] as const;

export const aiEngines = [
  { value: 'direct', label: 'OpenAI Direct' },
  { value: 'nsdeploy', label: 'Cognizant nsDeploy' }
] as const;

export type OtariImageRoute = { model: string; selector: string; requestId?: string };
export type Worksheet = { type: 'full' | 'half'; src: string; otariRoute?: OtariImageRoute };
