// Joint anchors and silhouettes are in the original WebP's pixel coordinates.
// Draw the cut-outs around the trunk in painter's order, with an inset socket
// behind each joint so a bent knee or a raised weapon stays connected.
export type Bone =
  | 'armL'
  | 'armR'
  | 'legL'
  | 'legR'
  | 'head'
  | 'tail'
  | 'wingL'
  | 'wingR'
  | 'cloakL'
  | 'cloakR'
  | 'pawL'
  | 'pawR'
  | 'shield'
  | 'staff'
  | 'axe'
  | 'mace'
export type Joint = {
  bone: Bone
  x: number
  y: number
  socket: number
  path: string
}
export type Rig = {
  kind: 'knight' | 'spirit' | 'drake' | 'golem' | 'bull' | 'bird' | 'wolf' | 'guard' | 'queen'
  width: number
  height: number
  body: string
  ink: string
  trim: string
  rear: Joint[]
  front: Joint[]
  lift: number
}

const joint = (bone: Bone, x: number, y: number, socket: number, path: string): Joint => ({
  bone,
  x,
  y,
  socket,
  path,
})

export const rigs: Rig[] = [
  {
    kind: 'knight',
    width: 260,
    height: 256,
    ink: '#39283b',
    trim: '#796275',
    lift: 0,
    body: 'M90 106L113 91L145 113L182 106L208 119L197 153L177 149L191 182L192 211L171 244L132 249L117 197L80 197L81 163L109 153Z',
    rear: [
      joint('legR', 188, 191, 12, 'M182 182L195 180L205 208L208 224L237 239V256H170L187 216L186 201Z'),
      joint('legL', 112, 185, 16, 'M119 174L125 190L113 213L114 256H50V244L72 224L79 189Z'),
    ],
    front: [
      joint('mace', 95, 138, 14, 'M0 0H110L88 82L70 116L78 132L101 128L110 141L84 164L64 222L50 243H0Z'),
      joint('armR', 194, 124, 20, 'M200 82L167 135L190 154L200 149L202 177L204 202L216 220H260V78Z'),
      joint('head', 149, 130, 22, 'M112 32H187L181 108L165 133L143 136L119 117Z'),
    ],
  },
  {
    kind: 'spirit',
    width: 249,
    height: 260,
    ink: '#341443',
    trim: '#753585',
    lift: 8,
    body: 'M64 114L83 88L144 63L169 85L190 124L180 155L157 185L145 174L115 190L99 175L103 156L87 134Z',
    rear: [
      joint('cloakL', 111, 151, 20, 'M0 124L77 121L109 135L97 174L39 239H0Z'),
      joint('cloakR', 164, 151, 17, 'M155 131L197 111L249 137V240H189L166 185Z'),
      joint('tail', 134, 168, 17, 'M123 150L145 152L170 215L151 260H43L100 180Z'),
    ],
    front: [
      joint('armL', 79, 119, 8, 'M9 98L57 104L79 107L83 123L63 139L16 151Z'),
      joint('armR', 189, 125, 9, 'M181 27H249V124L209 124L189 134L181 131L183 119L196 114L190 97L183 78Z'),
      joint('head', 131, 99, 18, 'M41 0H181L179 52L181 80L162 93L146 105L119 104L79 88L41 94Z'),
    ],
  },
  {
    kind: 'drake',
    width: 260,
    height: 227,
    ink: '#372443',
    trim: '#87708e',
    lift: 0,
    body: 'M72 92L94 64L125 16L151 52L177 75L188 129L160 159L125 182L89 165L79 123Z',
    rear: [
      joint('wingL', 100, 81, 12, 'M0 0H134L122 26L93 45L96 68L109 78L96 90L75 97L48 111L21 136L17 181H0Z'),
      joint('wingR', 208, 49, 10, 'M176 0H260V139L242 124L220 113L217 86L214 58L193 47Z'),
      joint(
        'tail',
        102,
        157,
        9,
        'M91 141L107 157L103 188L25 226H0V180L23 176L47 144L60 151L42 192L61 182L89 175Z',
      ),
      joint('legR', 146, 164, 12, 'M121 163L160 161L177 165L173 182L162 186L185 205L185 221H125L121 181Z'),
      joint('pawR', 181, 132, 13, 'M165 116L187 111L204 134L233 131L260 147V227H187L184 181L190 165L176 151Z'),
    ],
    front: [
      joint(
        'pawL',
        100,
        112,
        16,
        'M78 108L102 89L123 105L108 130L91 142L86 167L119 181L125 227H49L47 189L64 180L59 163L42 146L49 132Z',
      ),
      joint('head', 153, 70, 17, 'M121 0H160L188 36L215 46L222 72L208 108L181 106L162 83L129 69Z'),
    ],
  },
  {
    kind: 'golem',
    width: 231,
    height: 260,
    ink: '#441d2b',
    trim: '#96402d',
    lift: 0,
    body: 'M48 92L78 65L117 74L165 52L193 100L164 151L142 162L173 174L163 201L140 199L127 217L86 190L74 167L102 158L78 137L53 130Z',
    rear: [
      joint('legL', 103, 184, 16, 'M79 164H110L124 191L115 209L126 260H36L46 226L66 212L67 188Z'),
      joint('legR', 155, 182, 16, 'M133 184L146 162L172 165L178 174L166 200L180 220L209 237V260H134L141 210Z'),
    ],
    front: [
      joint('armL', 66, 121, 18, 'M0 54L76 53L84 84L86 140L70 158L64 214L44 235H0Z'),
      joint('armR', 173, 112, 20, 'M186 46L158 79L148 119L159 143L180 147L178 166L162 192L176 218L231 236V61Z'),
      joint('head', 117, 133, 20, 'M80 85L95 64L107 29H157L156 78L147 121L130 150L102 151L88 135Z'),
    ],
  },
  {
    kind: 'bull',
    width: 260,
    height: 234,
    ink: '#54182a',
    trim: '#94353c',
    lift: 0,
    body: 'M92 82L128 45L184 41L207 72L228 117L225 175L260 175L260 234L215 207L200 178L176 178L151 223L115 202L85 185L23 221L29 148L67 163L85 142L99 133L99 115Z',
    rear: [
      joint('legR', 186, 161, 18, 'M174 141L197 143L213 179L245 231H188L167 195Z'),
      joint('legL', 118, 155, 17, 'M100 141L128 134L137 169L110 234H43L81 175L97 171Z'),
    ],
    front: [
      joint('axe', 103, 116, 14, 'M0 0H77L89 70L88 78L109 94L117 119L94 139L94 168L78 171L65 153H0Z'),
      joint('armR', 216, 100, 22, 'M203 55L260 44V163L244 171L207 170L206 132L192 120L168 103L187 80Z'),
      joint('head', 150, 90, 19, 'M80 0H231L212 59L181 69L161 96L140 98L112 70L89 59Z'),
    ],
  },
  {
    kind: 'bird',
    width: 260,
    height: 214,
    ink: '#92221c',
    trim: '#f88012',
    lift: 9,
    body: 'M106 91L139 79L171 68L189 94L182 118L170 150L130 141L106 157L99 124Z',
    rear: [
      joint(
        'tail',
        115,
        137,
        12,
        'M4 144L67 152L100 142L120 128L114 148L111 161L123 177L142 181L155 163L205 184V214H4Z',
      ),
      joint('wingL', 113, 95, 17, 'M0 0H98L103 70L127 88L132 112L105 137L74 146L0 143Z'),
      joint('wingR', 183, 99, 15, 'M184 0H260V149L225 141L194 128L172 110L178 90L190 76Z'),
      joint('legL', 128, 148, 7, 'M122 135L143 141L158 169L134 178L117 174L112 161Z'),
      joint('legR', 182, 143, 8, 'M170 128L197 139L218 146L243 150L230 188L193 180L174 159Z'),
    ],
    front: [joint('head', 153, 78, 15, 'M99 0H182L184 58L167 63L168 89L144 88L106 65Z')],
  },
  {
    kind: 'wolf',
    width: 209,
    height: 260,
    ink: '#263459',
    trim: '#788ac0',
    lift: 0,
    body: 'M31 122L58 70L115 78L158 115L179 160L162 205L138 177L110 213L82 202L57 182Z',
    rear: [
      joint('tail', 55, 156, 10, 'M0 119L45 128L62 155L52 174L28 215H0Z'),
      joint('legR', 99, 193, 10, 'M84 184L111 184L119 241H78L85 219Z'),
      joint('pawL', 78, 178, 14, 'M56 174L79 160L94 181L78 206L69 230L71 260H0V216L29 219Z'),
      joint('pawR', 164, 187, 13, 'M151 186L171 164L209 222V260H154L162 224L144 202Z'),
    ],
    front: [joint('head', 123, 160, 27, 'M73 126L100 48L171 35L209 85L198 166L149 201L108 211L91 182Z')],
  },
  {
    kind: 'guard',
    width: 260,
    height: 254,
    ink: '#252341',
    trim: '#50648c',
    lift: 0,
    body: 'M31 82L43 23L117 7L180 24L231 5L240 71L217 123L260 189L252 222L180 198L135 229L90 173L62 179L81 106L46 95Z',
    rear: [
      joint('legL', 103, 148, 19, 'M75 140L109 125L119 171L104 244H40L71 168Z'),
      joint('legR', 172, 177, 13, 'M154 162L168 172L196 199L218 217L240 238H151L160 193Z'),
    ],
    front: [
      joint('armL', 74, 93, 15, 'M0 84L50 76L74 75L96 96L70 136L68 164L24 241H0Z'),
      joint('shield', 189, 117, 26, 'M161 56L207 49L260 75V225L220 235L199 202L166 179L151 120L148 92Z'),
      joint('head', 137, 73, 18, 'M111 0H169L162 52L148 79L127 74L112 56Z'),
    ],
  },
  {
    kind: 'queen',
    width: 260,
    height: 249,
    ink: '#302453',
    trim: '#707dc2',
    lift: 9,
    body: 'M86 88L99 56L151 44L203 84L228 112L197 122L206 153L170 145L166 249L116 249L109 145L89 126Z',
    rear: [
      joint('wingL', 95, 83, 11, 'M6 0H33L44 40L68 61L75 96L100 101L82 110L6 147Z'),
      joint('wingR', 182, 79, 13, 'M195 0H260V153L218 121L180 82L168 57Z'),
      joint('cloakR', 181, 122, 13, 'M164 103L209 111L260 141V249H172L166 189Z'),
    ],
    front: [
      joint(
        'staff',
        102,
        78,
        7,
        'M34 0H101L94 45L84 57L84 71L108 68L121 118L99 236L46 249H0V143L69 110L75 96L66 78L69 61L45 50Z',
      ),
      joint('armR', 179, 91, 7, 'M171 84L190 88L214 96L211 117L191 109L173 104Z'),
      joint('head', 140, 64, 11, 'M93 0H171L166 59L143 68L115 62L98 46Z'),
    ],
  },
]
