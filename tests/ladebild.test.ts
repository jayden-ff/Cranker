import { describe, expect, it } from 'vitest';
import { MAP_IDS, OWN_MAPS } from '../src/shared/maps';

const files = Object.keys(import.meta.glob(['../public/maps/*.webp', '../public/maps/klein/*.webp']));
describe('Ladescreen', () => {
  it.each([...MAP_IDS, ...Object.values(OWN_MAPS).flat()])('%s hat ein Bild (werkzeug/ladebilder.mjs)', (id) => { expect(files).toContain(`../public/maps/${id}.webp`); expect(files).toContain(`../public/maps/klein/${id}.webp`); });
});
