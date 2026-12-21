import { describe, expect, it } from 'vitest';
import { displayName, roomName } from '../../apps/web/lib/display-name';

describe('displayName (D061)', () => {
  it.each([
    ['Vip Salon', 'VIP Salon'],
    ['It Room', 'IT Room'],
    ['IT ROOM', 'IT Room'],
    ['Av Control Room', 'AV Control Room'],
    ['Hvac Cabinet', 'HVAC Cabinet'],
    ['IOT Lab', 'IoT Lab'],
    ['VR & XR Lab', 'VR & XR Lab'],
    ['AI Lab', 'AI Lab'],
    ['STAIR 03', 'Stairs 3'],
    ['Stair 02', 'Stairs 2'],
    ['Stairs 3', 'Stairs 3'],
    ['STAIRS', 'Stairs'],
    ['Stair', 'Stairs'],
    ['Physical disability', 'Physical Disability'],
    ['BIONICS AND REHABILITATION LAB', 'Bionics and Rehabilitation Lab'],
    ['Bionics and Rehabilitation Lab', 'Bionics and Rehabilitation Lab'],
    ['Electronics and Robotics Lab', 'Electronics and Robotics Lab'],
    ['MULTI-PURPOSE TRAINING', 'Multi-Purpose Training'],
    ['CORRIDOR 1', 'Corridor 1'],
    ['Physical Training Lab 2', 'Physical Training Lab 2'],
    ['HEARING DIFFICULTIES TRAINING 2', 'Hearing Difficulties Training 2'],
    ['OFFICE AREA 4', 'Office Area 4'],
    ['Hall of the Arts', 'Hall of the Arts'],
    ['THE LIBRARY', 'The Library'],
    ['G-05', 'G-05'],
    ['f-11 Lab', 'F-11 Lab'],
    ['Lab 3D Printing', 'Lab 3D Printing'],
    ['Women\'s Prayer Room', 'Women\'s Prayer Room'],
    ['  Main   Entrance ', 'Main   Entrance'],
    ['', ''],
  ])('%s -> %s', (input, expected) => expect(displayName(input, 'en')).toBe(expected));

  it('leaves Arabic unchanged', () => {
    for (const name of ['السلم ٣', 'غرفة تقنية المعلومات', 'VIP صالون']) expect(displayName(name, 'ar')).toBe(name);
  });

  it('is idempotent', () => {
    for (const name of ['Vip Salon', 'STAIR 03', 'BIONICS AND REHABILITATION LAB', 'IOT Lab']) expect(displayName(displayName(name, 'en'), 'en')).toBe(displayName(name, 'en'));
  });

  it('roomName picks the language and formats English only', () => {
    const room = { name: { en: 'Vip Salon', ar: 'صالون كبار الزوار' } };
    expect(roomName(room, 'en')).toBe('VIP Salon');
    expect(roomName(room, 'ar')).toBe('صالون كبار الزوار');
  });
});
