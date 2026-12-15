// Owns the three shared, unit-sized landmark meshes. No floor data or per-instance resources.
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, MeshBasicMaterial, MeshPhongMaterial } from 'three';
import type { MapTheme } from '../a11y/colour-modes';

type Vertex = [number, number, number];
export const landmarkFinishes = { steel: '#9daebb', glass: '#83cddc' } as const;
const { steel, glass } = landmarkFinishes;
const dark = '#172330', light = '#f4fbff', shadow = '#506271';

// Flat facets with vertex ink. The fourth channel is used only for the glass.
class Facets {
  positions: number[] = [];
  indices: number[] = [];
  inks: string[] = [];
  quad(ink: string, a: Vertex, b: Vertex, c: Vertex, d: Vertex, end = ink) {
    const i = this.inks.length;
    this.indices.push(i,i+1,i+2,i,i+2,i+3);
    this.positions.push(a[0],a[1],a[2], b[0],b[1],b[2], c[0],c[1],c[2], d[0],d[1],d[2]);
    this.inks.push(ink, end, end, ink);
  }
  // Extrude a side profile across x. The two ends can sit at different heights.
  beam(ink: string, x: number, w: number, z: number, to: number, y: number, h: number, rise = 0) {
    const a: Vertex = [x, y, z], b: Vertex = [x+w, y, z], c: Vertex = [x+w, y+rise, to], d: Vertex = [x, y+rise, to];
    const e: Vertex = [x, y+h, z], f: Vertex = [x+w, y+h, z], g: Vertex = [x+w, y+h+rise, to], i: Vertex = [x, y+h+rise, to];
    this.quad(ink, a,b,c,d); this.quad(ink, e,i,g,f);
    this.quad(ink, a,e,f,b); this.quad(ink, d,c,g,i);
    this.quad(ink, a,d,i,e); this.quad(ink, b,f,g,c);
  }
  finish(material: MeshBasicMaterial | MeshPhongMaterial) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setIndex(this.indices);
    const inks = this.inks;
    const colors = new Float32BufferAttribute(inks.length * 4, 4);
    geometry.setAttribute('color', colors);
    let key = '';
    function paint(theme: MapTheme, forced: boolean) {
      const next = theme.key + forced;
      if (key === next) return;
      key = next;
      const palette = new Map<string, Color>();
      const values = colors.array;
      for (let i=0; i<inks.length; i++) {
        const ink = inks[i];
        let color = palette.get(ink);
        if (!color) {
          color = new Color(forced ? (ink === dark || ink === shadow ? '#000000' : '#ffffff') : theme.color(ink));
          palette.set(ink, color);
        }
        values[4*i] = color.r;
        values[4*i+1] = color.g;
        values[4*i+2] = color.b;
        values[4*i+3] = ink === glass ? .43 : 1;
      }
      colors.needsUpdate = true;
    }
    return { geometry, material, paint };
  }
}

const surface = { vertexColors: true, side: DoubleSide, toneMapped: false } as const;
function escalator() {
  const m = new Facets();
  // The low landing is at +Z. Tread noses and risers are separate faces.
  m.beam(shadow, -.44, .88, -.4, .4, .52, .12, -.52);
  for (let i = 0; i < 32; i++) {
    const z = .4 - i * .025, y = .14 + i * .52 / 32;
    m.quad(steel, [-.4,y,z], [.4,y,z], [.4,y,z-.025], [-.4,y,z-.025], light);
    m.quad(dark, [-.4,y-.02,z], [.4,y-.02,z], [.4,y,z], [-.4,y,z]);
    m.quad('#edb954', [-.4,y+.001,z], [.4,y+.001,z], [.4,y+.001,z-.003], [-.4,y+.001,z-.003]);
  }
  for (const sign of [-1,1]) {
    const y = sign === 1 ? .12 : .64;
    m.beam(steel, -.5, 1, sign*.4, sign*.5, y-.12, .12);
    for (let i = -8; i <= 8; i++) {
      const x = i*.045;
      m.quad(shadow,[x,y+.002,sign*.41],[x+.009,y+.002,sign*.41],[x+.009,y+.002,sign*.49],[x,y+.002,sign*.49]);
    }
  }
  for (const x of [-.45, .45]) {
    for (const [z,to,y,rise] of [[-.47,-.4,.64,0],[-.4,.4,.64,-.52],[.4,.47,.12,0]]) {
      m.beam(steel, x-.05, .1, z,to,y-.11,.16,rise);
      m.beam(dark, x-.045, .09, z,to,y+.29,.046,rise);
      m.beam(light, x-.012, .024, z,to,y+.272,.018,rise);
    }
    for (const s of [-1,1]) {
      const y = s === 1 ? .12 : .64;
      m.beam(steel, x-.05,.1,s*.47,s*.494,y,.23);
      m.beam(dark, x-.045,.09,s*.47,s*.498,y+.29,.046,-.095);
    }
  }
  // Draw the glass last so the treads remain visible through it in one pass.
  for (const x of [-.45,.45]) {
    m.quad(glass, [x,.69,-.4],[x,.17,.4],[x,.392,.4],[x,.912,-.4]);
    for (const s of [-1,1]) {
      const y = s === 1 ? .12 : .64;
      m.quad(glass,[x,y+.05,s*.4],[x,y+.05,s*.47],[x,y+.272,s*.47],[x,y+.272,s*.4]);
    }
  }
  // No depth write: the route line and arrow ride on and under the treads (the model rises above the floor on every floor) and must stay visible; the pieces above are already ordered back to front.
  const material = new MeshPhongMaterial({ ...surface, flatShading: true, transparent: true, depthWrite: false, shininess: 38 });
  material.forceSinglePass = true;
  return m.finish(material);
}

function lift() {
  const m = new Facets();
  m.beam(shadow, -.5,1,-.5,.47,0,.99);
  m.beam(light, -.5,1,-.5,.5,.965,.035);
  m.beam(dark, -.39,.78,.47,.48,0,.85);
  // Long silver reflection bands across the roof, returns and split door leaves.
  const stops = [steel, light, steel, '#788997', steel, light, steel];
  for (let i=0; i<6; i++) {
    const a = i/6-.5, b = (i+1)/6-.5;
    m.quad(stops[i], [a*.94,1.002,.47],[b*.94,1.002,.47],[b*.94,1.002,-.47],[a*.94,1.002,-.47],stops[i+1]);
    for (const s of [-1,1]) {
      const x = s*.501;
      m.quad(stops[i], [x,.02,a*.94],[x,.02,b*.94],[x,.96,b*.94],[x,.96,a*.94],stops[i+1]);
      const l = s*(.18+a*.33), r = s*(.18+b*.33);
      m.quad(stops[i], [l,.015,.49],[r,.015,.49],[r,.81,.49],[l,.81,.49],stops[i+1]);
    }
  }
  for (const x of [-.5,.39]) m.beam(light,x,.11,.47,.5,0,.965);
  m.beam(steel,-.39,.78,.47,.5,.85,.115);
  m.beam(dark,-.13,.26,.5,.501,.87,.075);
  m.beam(dark,.412,.06,.5,.501,.34,.17);
  m.beam(light,.427,.03,.501,.502,.435,.025);
  return m.finish(new MeshPhongMaterial({ ...surface, flatShading: true, specular: '#abbaca', shininess: 22 }));
}

function restroom() {
  const m = new Facets();
  const edge = (i: number): Vertex => [.5*Math.cos(i*Math.PI/10), 0, .5*Math.sin(i*Math.PI/10)];
  for (let i=0; i<20; i+=2) m.quad(dark, [0,0,0], edge(i), edge(i+1), edge(i+2));

  // Horizontal slices of the tank, seat and curved bowl down to its pedestal.
  function slice(top: number, bottom: number, left: number, right: number, footLeft = left, footRight = right) {
    m.quad(light, [left,.002,top], [right,.002,top], [footRight,.002,bottom], [footLeft,.002,bottom]);
  }
  slice(-.315, -.265, -.285, -.075);
  slice(-.265, .005, -.27, -.09, -.25, -.105);
  slice(-.08, -.025, -.06, .34);
  slice(.005, .055, -.25, .335, -.235, .325);
  slice(.055, .125, -.235, .325, -.19, .285);
  slice(.125, .18, -.19, .285, -.155, .215);
  slice(.18, .21, -.155, .215, -.16, .105);
  slice(.21, .295, -.16, .105, -.19, .125);
  slice(.295, .34, -.21, .145);
  return m.finish(new MeshBasicMaterial(surface));
}

const started = process.env.NODE_ENV !== 'production' ? performance.now() : 0;
export const landmarkModels = { restroom: restroom(), escalator: escalator(), elevator: lift() };
if (process.env.NODE_ENV !== 'production') performance.measure('landmarks:shared', { start: started });
