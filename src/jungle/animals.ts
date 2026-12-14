export const animals = [
  { id: 'macaw', name: 'Scarlet macaw', scientific: 'Ara macao', side: -1, height: 2.8, size: 1.05, clue: 'Look left, high in the leaves.', fact: 'Its strong curved beak can crack open hard nuts.' },
  { id: 'howler', name: 'Red howler monkey', scientific: 'Alouatta seniculus', side: 1, height: 2.4, size: 1, clue: 'Look right, along the branches.', fact: 'A howler monkey can grip a branch with its tail.' },
  { id: 'capybara', name: 'Capybara', scientific: 'Hydrochoerus hydrochaeris', side: -1, height: 0.05, size: 1.05, clue: 'Look left, by the ripples.', fact: 'The capybara is the largest rodent in the world.' },
  { id: 'tapir', name: 'Lowland tapir', scientific: 'Tapirus terrestris', side: 1, height: 0.04, size: 1.16, clue: 'Look right, near the broad leaves.', fact: 'A tapir uses its flexible snout to pick up fruit and leaves.' },
  { id: 'jaguar', name: 'Jaguar', scientific: 'Panthera onca', side: -1, height: 0.06, size: 1.13, clue: 'Look left, near the old fallen tree.', fact: 'The dark rings on a jaguar’s coat are called rosettes.' }
] as const;

export const asset = (path: string) => `${import.meta.env.BASE_URL}jungle/${path}`;
export const stopDistance = (index: number) => (index + 1) * 12;
