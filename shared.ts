// Public roster. IDs 0 to 5 are saved in older sessions. Seat numbers are independent.
export const doctors = [
  {
    name: 'Dr. Fuse',
    full: 'Dr. Otto Fuse',
    field: 'Experimental medicine',
    line: 'Hold this. If it gets warm, let go.',
  },
  {
    name: 'Dr. Vex',
    full: 'Dr. Vera Vex',
    field: 'Patient relations',
    line: 'I read your chart. You left out the good part.',
  },
  {
    name: 'Dr. Jinx',
    full: 'Dr. Julian Jinx',
    field: 'Anesthesiology',
    line: 'Count backward from ten. I want to see if you can.',
  },
  { name: 'Dr. Oops', full: 'Dr. Oscar Oops', field: 'General surgery', line: 'Has anybody seen my watch?' },
  {
    name: 'Dr. Hex',
    full: 'Dr. Hattie Hex',
    field: 'Second opinions',
    line: 'You’re right. The first doctor was an idiot, too.',
  },
  {
    name: 'Dr. Bones',
    full: 'Dr. Beau Bones',
    field: 'Orthopedics',
    line: 'Relax. You’ve got another one on the other side.',
  },
  {
    name: 'Dr. Grim',
    full: 'Dr. Mortimer Grim',
    field: 'Discharge planning',
    line: 'Go ahead and cancel that follow-up.',
  },
  {
    name: 'Dr. Snakes',
    full: 'Dr. Cleo Snakes',
    field: 'Ophthalmology',
    line: 'Look me in the eyes. No, these two.',
  },
  {
    name: 'Dr. Acula',
    full: 'Dr. Vesper Acula',
    field: 'Hematology',
    line: 'Your blood work was exquisite.',
  },
  {
    name: 'Dr. Plague',
    full: 'Dr. Basil Plague',
    field: 'Infectious disease',
    line: 'Good news. They’re naming it after you.',
  },
  {
    name: 'Dr. Spin',
    full: 'Dr. Miles Spin',
    field: 'Preowned organs',
    line: 'One previous owner. Never smoked. Mostly highway miles.',
  },
] as const
export const roster = [6, 7, 8, 9, 10, 0, 1, 2, 3, 4, 5]
export const validDoctor = (i: number) => Number.isInteger(i) && i >= 0 && i < doctors.length
