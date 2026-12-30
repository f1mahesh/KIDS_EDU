export type RollSummary = {
  pins: number; gutter: boolean; power: number; target: number; hook: number; input: 'camera' | 'buttons'
}

export function tipChoices(roll: RollSummary) {
  const choices = [
    roll.target < -.32 ? 'Aim a little farther right to reach the middle pins.' :
      roll.target > .32 ? 'Aim a little farther left to reach the middle pins.' :
      'Try aiming just beside the front pin to send the other pins in more directions.',
    roll.input === 'camera' ? 'Keep your wrist steady and open your hand during a smooth upward swing.' :
      'Make a small change to the power slider and watch how the pins scatter.',
    'Check where the dotted line meets the pins before you roll.'
  ]
  if (roll.pins === 10) choices[0] = 'Try the same direction and power again to see if you can repeat the result.'
  return choices
}

export function selectTip(choices: string[], response: string) {
  const number = response.trim().match(/^([123])(?:[.)])?$/)?.[1]
  return number ? choices[Number(number) - 1] : undefined
}
