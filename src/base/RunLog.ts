import * as THREE from "three";

/**
 * Tally marks: groups of four upright strokes with a fifth slashed across. `partial` (0..1) draws
 * one more stroke partway, for the pop-up's animation. Groups wrap after `perRow`.
 */
export function drawTally(
  c: CanvasRenderingContext2D,
  count: number,
  partial: number,
  x: number,
  y: number,
  size: number,
  color: string,
  perRow = 10,
): void {
  c.strokeStyle = color;
  c.lineCap = "round";
  c.lineWidth = Math.max(2, size * 0.09);
  const gap = size * 0.28; // between strokes
  const groupW = gap * 3 + size * 0.75; // a group of five and the space after it
  const stroke = (i: number, k: number) => {
    const group = Math.floor(i / 5);
    const j = i % 5;
    const gx = x + (group % perRow) * groupW;
    const gy = y + Math.floor(group / perRow) * size * 1.35;
    let x0: number, y0: number, x1: number, y1: number;
    if (j < 4) {
      x0 = x1 = gx + j * gap;
      y0 = gy;
      y1 = gy + size;
    } else {
      x0 = gx - size * 0.12;
      y0 = gy + size * 0.8;
      x1 = gx + gap * 3 + size * 0.12;
      y1 = gy + size * 0.2;
    }
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k);
    c.stroke();
  };
  for (let i = 0; i < count; i++) stroke(i, 1);
  if (partial > 0) stroke(count, partial);
}

/** How many tally marks fit the board (two rows of seven groups); past that, the number tells it. */
const BOARD_MARKS = 70;

/**
 * The run log on the wall of your quarters, between the bunk and the locker: how many sorties you've flown, as
 * tally marks, and on which run you first beat the game. Redrawn whenever you get back.
 */
export class RunLogSign {
  readonly root = new THREE.Group();
  private readonly canvas = document.createElement("canvas");
  private readonly texture: THREE.CanvasTexture;

  constructor() {
    const W = 4.2;
    const H = 2.55;
    this.canvas.width = 1024;
    this.canvas.height = Math.round((1024 * H) / W);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(W, H),
      new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false }),
    );
    screen.userData.noOutline = true;
    screen.userData.noHalo = true;
    const frameMat = new THREE.MeshToonMaterial({ color: "#e2733a" });
    const bar = (w: number, h: number, x: number, y: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.2), frameMat);
      m.position.set(x, y, -0.06);
      return m;
    };
    this.root.add(
      screen,
      bar(W + 0.4, 0.2, 0, H / 2 + 0.1),
      bar(W + 0.4, 0.2, 0, -H / 2 - 0.1),
      bar(0.2, H, -W / 2 - 0.1, 0),
      bar(0.2, H, W / 2 + 0.1, 0),
    );
  }

  /** `beatOn`: the run you first beat the game on (0 = not yet, or not recorded). */
  draw(runs: number, wins: number, beatGame: boolean, beatOn: number): void {
    const c = this.canvas.getContext("2d")!;
    const { width: w, height: h } = this.canvas;
    c.fillStyle = "#1d2a22"; // a chalkboard
    c.fillRect(0, 0, w, h);
    c.fillStyle = "rgba(255, 255, 255, 0.03)";
    for (let i = 0; i < 40; i++)
      c.fillRect((i * 263) % w, (i * 151) % h, 90, 2);

    c.textBaseline = "middle";
    c.textAlign = "center";
    c.fillStyle = "#f2c46d";
    c.font = "900 66px Georgia, serif";
    c.fillText("SORTIE LOG", w / 2, 58);
    c.fillStyle = "rgba(242, 196, 109, 0.45)";
    c.fillRect(60, 102, w - 120, 4);

    c.textAlign = "left";
    c.fillStyle = "#efe9f7";
    c.font = "800 56px Georgia, serif";
    c.fillText("RUNS FLOWN", 60, 170);
    c.textAlign = "right";
    c.fillStyle = "#6ff7ff";
    c.font = "900 104px Georgia, serif";
    c.fillText(String(runs), w - 60, 172);

    drawTally(
      c,
      Math.min(runs, BOARD_MARKS),
      0,
      80,
      240,
      70,
      "rgba(255, 255, 255, 0.88)",
      7,
    );
    if (runs === 0) {
      c.textAlign = "center";
      c.fillStyle = "rgba(255, 255, 255, 0.45)";
      c.font = "italic 600 44px Georgia, serif";
      c.fillText("No sorties yet", w / 2, 300);
    }

    c.fillStyle = "rgba(242, 196, 109, 0.45)";
    c.fillRect(60, h - 108, w - 120, 4);
    c.textAlign = "center";
    c.font = "800 52px Georgia, serif";
    if (beatGame) {
      c.fillStyle = "#f2c46d";
      const first = beatOn > 0 ? `BEATEN ON RUN #${beatOn}` : "GAME BEATEN";
      c.fillText(
        wins > 1 ? `${first}  ·  WINS: ${wins}` : first,
        w / 2,
        h - 54,
        w - 100,
      );
    } else {
      c.fillStyle = "rgba(255, 255, 255, 0.55)";
      c.fillText("NOT BEATEN YET", w / 2, h - 54);
    }
    this.texture.needsUpdate = true;
  }
}
