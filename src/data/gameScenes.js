// The drawings a song's line paints, keyed by song id. Each stroke is one phrase
// of the song: the notes to catch from beat `from` up to beat `to` land along it,
// in order, and the brush lifts between strokes. `points` are in board units
// (the field is 1000 x 600) and get smoothed into a curve, so a few are enough.
// `machine` is where the frisbee machine stands, clear of the drawing; without
// it the machine is in the middle of the field.
export const SCENES = {
  // The practice throw: one short arc from beside Kora, with the single note at its end
  practice: {
    machine: [790, 400],
    strokes: [{ id: 'arc', from: 0, to: Infinity, points: [[440, 380], [350, 318], [255, 318], [185, 385]] }],
  },
  // A river valley, drawn far to near as the song builds. The slow opening is
  // the two ranges and the sun, in long sweeps. The theme draws the river's banks,
  // its repeat the pines and the cabin with its smoke, and the high run fills in
  // the water, the reeds and a rock, then birds, a tree and, on the last notes, a cloud.
  // Every stretch between two notes is long enough that it has to be painted.
  'rivers-flow-in-you': {
    machine: [900, 525],
    strokes: [
      { id: 'far-range', from: 0, to: 6.5, points: [[40, 232], [130, 172], [215, 206], [320, 112], [420, 192], [520, 142], [612, 196]] },
      { id: 'near-range', from: 6.5, to: 13.5, points: [[556, 204], [650, 150], [730, 86], [800, 152], [872, 122], [962, 192]] },
      { id: 'sun', from: 13.5, to: 16.25, closed: true, points: [[200, 30], [232, 43], [245, 75], [232, 107], [200, 120], [168, 107], [155, 75], [168, 43]] },
      { id: 'far-bank', from: 16.25, to: 22, points: [[500, 205], [455, 240], [540, 285], [610, 335], [480, 392], [270, 445], [120, 515], [60, 585]] },
      { id: 'near-bank', from: 22, to: 28, points: [[535, 205], [510, 238], [620, 280], [720, 335], [640, 405], [500, 470], [420, 530], [385, 592]] },
      { id: 'pine-1', from: 28, to: 32.25, points: [[128, 402], [172, 350], [150, 350], [186, 300], [168, 300], [196, 248], [224, 300], [206, 300], [242, 350], [220, 350], [264, 402]] },
      { id: 'pine-2', from: 32.25, to: 36, points: [[440, 372], [308, 372], [308, 372], [344, 322], [328, 322], [360, 270], [374, 210], [388, 270], [420, 322], [404, 322], [440, 372]] },
      { id: 'cabin', from: 36, to: 40, points: [[770, 402], [770, 340], [770, 340], [826, 298], [826, 298], [882, 340], [882, 340], [882, 402], [882, 402], [770, 402]] },
      { id: 'smoke', from: 40, to: 42, points: [[858, 316], [846, 282], [874, 256], [852, 226], [880, 198], [864, 168]] },
      { id: 'ripple-1', from: 42, to: 44, points: [[330, 440], [380, 431], [430, 442], [480, 431], [530, 440]] },
      { id: 'ripple-2', from: 44, to: 46, points: [[215, 497], [265, 488], [315, 499], [365, 488], [420, 496]] },
      { id: 'ripple-3', from: 46, to: 48.25, points: [[130, 552], [180, 543], [230, 554], [280, 543], [335, 551]] },
      { id: 'reed-1', from: 48.25, to: 50.5, points: [[680, 595], [694, 540], [688, 490], [712, 440], [746, 424]] },
      { id: 'reed-2', from: 50.5, to: 53, points: [[748, 595], [740, 545], [756, 500], [778, 462], [806, 452]] },
      { id: 'rock', from: 53, to: 55.25, points: [[498, 578], [518, 526], [570, 504], [626, 526], [646, 578]] },
      { id: 'bird-1', from: 55.25, to: 57.25, points: [[380, 82], [415, 48], [450, 84], [485, 48], [520, 82]] },
      { id: 'bird-2', from: 57.25, to: 60, points: [[560, 62], [592, 30], [622, 64], [652, 30], [684, 58]] },
      { id: 'tree', from: 60, to: 63.375, points: [[946, 432], [946, 372], [914, 356], [904, 320], [924, 290], [956, 282], [984, 300], [989, 336], [972, 360], [946, 372]] },
      { id: 'cloud', from: 63.375, to: Infinity, closed: true, points: [[760, 62], [778, 34], [812, 28], [836, 44], [866, 30], [896, 44], [900, 70], [868, 84], [790, 84]] },
    ],
  },
}
