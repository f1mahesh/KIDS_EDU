export const crayons = {
  1: { name: 'Red', color: '#ec6680' },
  2: { name: 'Yellow', color: '#f6c551' },
  3: { name: 'Blue', color: '#62b7f0' },
  4: { name: 'Green', color: '#70cf97' },
  5: { name: 'Purple', color: '#ac8ae7' },
  6: { name: 'Rainbow', color: 'linear-gradient(135deg, #ef718c, #ffd55e, #92dfa9, #65c6ec, #b899eb)' }
} as const;

export type Crayon = keyof typeof crayons;
type Area = [part: string, number: Crayon, x: number, y: number, outline: string];

export const pictures: { name: string; areas: Area[] }[] = [
  {
    name: 'Rocket',
    areas: [
      ['left fin', 1, 91, 168, 'M112 121 Q76 135 72 184 L111 174 Z'],
      ['right fin', 1, 209, 168, 'M188 121 Q224 135 228 184 L189 174 Z'],
      ['flame', 6, 150, 208, 'M131 184 H169 Q181 205 150 230 Q119 205 131 184 Z'],
      ['body', 3, 150, 157, 'M118 76 H182 Q199 115 190 174 Q150 196 110 174 Q101 115 118 76 Z'],
      ['nose', 1, 150, 59, 'M118 76 Q129 46 150 26 Q171 46 182 76 Q150 90 118 76 Z'],
      ['window', 2, 150, 116, 'M150 95 a21 21 0 1 1 0 42 a21 21 0 1 1 0-42 Z']
    ]
  },
  {
    name: 'Butterfly',
    areas: [
      ['lower left wing', 5, 104, 174, 'M143 121 Q71 126 70 172 Q65 205 101 205 Q129 204 148 167 Z'],
      ['lower right wing', 5, 196, 174, 'M157 121 Q229 126 230 172 Q235 205 199 205 Q171 204 152 167 Z'],
      ['upper left wing', 6, 89, 119, 'M148 119 Q104 44 63 46 Q24 45 36 94 Q46 147 143 154 Z'],
      ['upper right wing', 6, 211, 119, 'M152 119 Q196 44 237 46 Q276 45 264 94 Q254 147 157 154 Z'],
      ['left wing spot', 1, 70, 82, 'M70 67 a15 15 0 1 1 0 30 a15 15 0 1 1 0-30 Z'],
      ['right wing spot', 1, 230, 82, 'M230 67 a15 15 0 1 1 0 30 a15 15 0 1 1 0-30 Z'],
      ['body', 2, 150, 149, 'M150 93 C169 93 170 195 150 200 C130 195 131 93 150 93 Z']
    ]
  },
  {
    name: 'Ice cream',
    areas: [
      ['cone', 2, 150, 171, 'M105 139 H195 L158 220 Q150 235 142 220 Z'],
      ['bottom scoop', 6, 150, 122, 'M91 139 Q86 99 121 93 H179 Q214 99 209 139 Q198 155 180 145 Q165 155 150 145 Q135 155 120 145 Q102 155 91 139 Z'],
      ['top scoop', 5, 150, 77, 'M106 96 Q101 54 139 49 Q197 41 194 96 Q182 112 164 101 Q150 112 136 101 Q117 112 106 96 Z'],
      ['cherry', 1, 150, 42, 'M150 26 a16 16 0 1 1 0 32 a16 16 0 1 1 0-32 Z']
    ]
  },
  {
    name: 'Kite',
    areas: [
      ['top left', 1, 119, 82, 'M150 24 L64 105 H150 Z'],
      ['top right', 3, 180, 82, 'M150 24 L236 105 H150 Z'],
      ['bottom left', 4, 119, 126, 'M64 105 L150 178 V105 Z'],
      ['bottom right', 2, 180, 126, 'M236 105 L150 178 V105 Z'],
      ['tail bow', 6, 150, 207, 'M150 197 L175 190 Q182 207 175 224 L150 216 L125 224 Q118 207 125 190 Z']
    ]
  }
];
