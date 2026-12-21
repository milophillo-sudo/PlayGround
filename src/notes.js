import * as THREE from 'three';
import {
  LANE_COLORS, LANE_GLOWS, makeNoteTexture, makeWideTexture, makeHoldBodyTexture,
  makeGlowTexture, makeArrowTexture, makePillarTexture,
} from './textures.js';
import { LANE_X, LANE_COUNT, LANE_HALF, NOTE_Y, HIT_Z, LANE_W, NOTE_W, NOTE_H } from './layout.js';

const wideSize = () => ({ w: LANE_W + 0.25, h: (LANE_W + 0.25) / 4 });
const HOLD_BODY_W = NOTE_W * 0.72;
const IDENTITY_SCROLL = (t) => t;
const HOLD_FAIL_FADE_ALPHA = 0.42;
const HOLD_FAIL_FADE_TIME = 0.6;

export class NoteManager {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.views = new Map();
    this.scrollFn = IDENTITY_SCROLL;
    this._frustum = new THREE.Frustum();
    this._projScreenMatrix = new THREE.Matrix4();
    this._cullSphere = new THREE.Sphere();

    // Shared textures.
    this.tex = {
      tap: LANE_COLORS.map((c) => makeNoteTexture(c, 'tap')),
      hold: LANE_COLORS.map((c) => makeNoteTexture(c, 'hold')),
      glow: LANE_COLORS.map((_, i) => makeGlowTexture(LANE_GLOWS[i])),
      body: LANE_COLORS.map((c) => makeHoldBodyTexture(c)),
      swipeL: makeWideTexture('swipeL', '#ff9be1'),
      swipeR: makeWideTexture('swipeR', '#ff9be1'),
      beam: makeWideTexture('beam', '#9fefff'),
      arrow: makeArrowTexture('#ff9be1'),
      arrowBeam: makeArrowTexture('#9fefff'),
      pillar: makePillarTexture('#9fefff'),
      whiteGlow: makeGlowTexture('#ffffff'),
      whiteNote: makeNoteTexture('#ffffff', 'hold'),
    };

    // Shared geometries built around the thin 3:1 note silhouette.
    const wide = wideSize();
    this.lanes = LANE_COUNT;
    this.geo = {
      note: new THREE.PlaneGeometry(NOTE_W, NOTE_H),
      noteSmall: new THREE.PlaneGeometry(NOTE_W, NOTE_H * 0.82),
      glow: new THREE.PlaneGeometry(NOTE_W * 1.7, NOTE_H * 2.9),
      wide: new THREE.PlaneGeometry(wide.w, wide.h),
      wideGlow: new THREE.PlaneGeometry(wide.w + 2.0, wide.h + 2.2),
      beamWall: new THREE.PlaneGeometry(wide.w, 4.6),
      arrow: new THREE.PlaneGeometry(0.78, 0.78),
      body: new THREE.PlaneGeometry(1, 1),
      quad: new THREE.PlaneGeometry(1, 1),
    };

    // Shared materials.
    this.laneMats = LANE_COLORS.map((_, i) => new THREE.MeshBasicMaterial({
      map: this.tex.tap[i], transparent: true, depthWrite: false, toneMapped: false,
    }));
    this.holdMats = LANE_COLORS.map((_, i) => new THREE.MeshBasicMaterial({
      map: this.tex.hold[i], transparent: true, depthWrite: false, toneMapped: false,
    }));
    this.laneGlowMats = LANE_GLOWS.map((c, i) => new THREE.MeshBasicMaterial({
      map: this.tex.glow[i], color: new THREE.Color(c), transparent: true, opacity: 0.62,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    this.shadowMat = new THREE.MeshBasicMaterial({
      color: 0x01040c, transparent: true, opacity: 0.7, depthWrite: false, toneMapped: false,
    });
    this.wideMats = {
      swipeL: new THREE.MeshBasicMaterial({ map: this.tex.swipeL, transparent: true, depthWrite: false, toneMapped: false }),
      swipeR: new THREE.MeshBasicMaterial({ map: this.tex.swipeR, transparent: true, depthWrite: false, toneMapped: false }),
      beam: new THREE.MeshBasicMaterial({ map: this.tex.beam, transparent: true, depthWrite: false, toneMapped: false }),
    };
    this.wideGlowMats = {
      swipeL: new THREE.MeshBasicMaterial({
        map: this.tex.whiteGlow, color: 0xff5ecf, transparent: true, opacity: 0.5,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      }),
      swipeR: new THREE.MeshBasicMaterial({
        map: this.tex.whiteGlow, color: 0xff5ecf, transparent: true, opacity: 0.5,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      }),
      beam: new THREE.MeshBasicMaterial({
        map: this.tex.whiteGlow, color: 0x66e6ff, transparent: true, opacity: 0.62,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      }),
    };
    this.wallMat = new THREE.MeshBasicMaterial({
      map: this.tex.pillar, color: 0x9fefff, transparent: true, opacity: 0.6,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    // End cap of a hold uses a white bar and white glow.
    this.whiteNoteMat = new THREE.MeshBasicMaterial({
      map: this.tex.whiteNote, transparent: true, depthWrite: false, toneMapped: false,
    });
    this.whiteGlowMat = new THREE.MeshBasicMaterial({
      map: this.tex.whiteGlow, color: 0xffffff, transparent: true, opacity: 0.62,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    this.arrowMats = LANE_COLORS.map(() => new THREE.MeshBasicMaterial({
      map: this.tex.arrow, color: 0xff9be1, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    }));
  }

  reset() {
    for (const view of this.views.values()) this._destroyView(view);
    this.views.clear();
  }

  /** Rebuild lane-width-dependent wide-note geometry after a lane change. */
  setLaneCount(count) {
    if (count === this.lanes) return;
    this.lanes = count;
    this.reset();
    for (const key of ['wide', 'wideGlow', 'beamWall']) this.geo[key].dispose();
    const wide = wideSize();
    this.geo.wide = new THREE.PlaneGeometry(wide.w, wide.h);
    this.geo.wideGlow = new THREE.PlaneGeometry(wide.w + 2.0, wide.h + 2.2);
    this.geo.beamWall = new THREE.PlaneGeometry(wide.w, 4.6);
  }

  setChart(notes) {
    this.reset();
    this.notes = notes;
    for (const n of notes) {
      n.spawned = false;
      n.view = null;
      n._scrollFn = null;
    }
  }

  /**
   * Install the integrated scroll-distance function S(t) for SV charts.
   * Notes are positioned by S(noteTime) - S(songTime), so scroll changes
   * alter approach speed without ever shifting a note off its hit time.
   */
  setScrollFn(fn) {
    const next = typeof fn === 'function' ? fn : IDENTITY_SCROLL;
    if (next === this.scrollFn) return;
    this.scrollFn = next;
    if (this.notes) {
      for (const n of this.notes) n._scrollFn = null;
    }
  }

  _createView(note) {
    const g = new THREE.Group();
    g.renderOrder = 4;
    const view = { note, group: g, type: note.type, extras: [] };

    if (note.type === 'tap' || note.type === 'hold') {
      const lane = note.lane;
      const shadow = new THREE.Mesh(this.geo.note, this.shadowMat);
      shadow.position.set(0, -0.05, -0.10);
      shadow.scale.set(1.045, 1.14, 1);
      const glow = new THREE.Mesh(this.geo.glow, this.laneGlowMats[lane]);
      glow.position.z = -0.06;
      const main = new THREE.Mesh(this.geo.note, note.type === 'hold' ? this.holdMats[lane] : this.laneMats[lane]);
      main.renderOrder = 5;
      g.add(shadow);
      g.add(glow);
      g.add(main);
      view.main = main;
      view.glow = glow;
      view.shadow = shadow;
    } else if (note.type === 'swipeL' || note.type === 'swipeR' || note.type === 'beam') {
      const wideGlow = new THREE.Mesh(this.geo.wideGlow, this.wideGlowMats[note.type]);
      wideGlow.position.z = -0.12;
      wideGlow.renderOrder = 3;
      g.add(wideGlow);
      if (note.type === 'beam') {
        const wall = new THREE.Mesh(this.geo.beamWall, this.wallMat);
        wall.position.set(0, 1.35, -0.5);
        wall.renderOrder = 2;
        g.add(wall);
        view.wall = wall;
      }
      const main = new THREE.Mesh(this.geo.wide, this.wideMats[note.type]);
      main.renderOrder = 6;
      g.add(main);
      view.main = main;
      view.glow = wideGlow;

      if (note.type !== 'beam') {
        const dir = note.type === 'swipeL' ? -1 : 1;
        view.dir = dir;
        view.arrows = [];
        for (let i = 0; i < 4; i++) {
          const aMat = this.arrowMats[note.lane].clone();
          const arrow = new THREE.Mesh(this.geo.arrow, aMat);
          arrow.scale.x = dir;
          arrow.renderOrder = 7;
          arrow.position.set(0, 1.5, 0.1);
          g.add(arrow);
          view.arrows.push({ mesh: arrow, mat: aMat, offset: i / 4 });
        }
      }
    }

    // Hold body & tail live in world space.  The body sits on the same Y plane
    // as the note heads (NOTE_Y) instead of lying down on the lane floor.
    if (note.type === 'hold') {
      const lane = note.lane;
      const bodyTex = this.tex.body[lane].clone();
      bodyTex.needsUpdate = true;
      bodyTex.wrapS = THREE.RepeatWrapping;
      bodyTex.wrapT = THREE.RepeatWrapping;
      const bodyMat = new THREE.MeshBasicMaterial({
        map: bodyTex, color: new THREE.Color(LANE_COLORS[lane]), transparent: true, opacity: 0.95,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      });
      const body = new THREE.Mesh(this.geo.body, bodyMat);
      body.rotation.x = -Math.PI / 2;
      body.position.set(LANE_X[lane], NOTE_Y, 0);
      body.renderOrder = 3;
      this.group.add(body);
      view.body = body;
      view.bodyTex = bodyTex;
      view.bodyMat = bodyMat;

      // Tail (end of hold) is a white bar with a white glow.
      const tail = new THREE.Group();
      const tailGlow = new THREE.Mesh(this.geo.noteSmall, this.whiteGlowMat);
      tailGlow.scale.setScalar(1.3);
      const tailMesh = new THREE.Mesh(this.geo.noteSmall, this.whiteNoteMat);
      tail.add(tailGlow);
      tail.add(tailMesh);
      tail.renderOrder = 4;
      this.group.add(tail);
      view.tail = tail;
      view.tailMesh = tailMesh;
      view.tailGlow = tailGlow;
    }

    this.group.add(g);
    view.position = new THREE.Vector3();
    this.views.set(note, view);
    note.view = view;
    return view;
  }

  _destroyView(view) {
    if (view.group.parent) view.group.parent.remove(view.group);
    if (view.body && view.body.parent) view.body.parent.remove(view.body);
    if (view.tail && view.tail.parent) view.tail.parent.remove(view.tail);
    if (view.fading) {
      for (const item of view.fading.items) {
        if (item.mat !== view.bodyMat) item.mat.dispose?.();
      }
      view.fading = null;
    }
    if (view.bodyMat) view.bodyMat.dispose();
    if (view.bodyTex) view.bodyTex.dispose();
    if (view.arrows) view.arrows.forEach((a) => a.mat.dispose());
  }

  /**
   * Spawn and update note visuals.
   * @param {number} songTime
   * @param {number} approach seconds visible before hitting
   * @param {number} time visual clock (banked for pause/fail animations)
   */
  update(songTime, approach, time, dt) {
    const notes = this.notes;
    if (!notes) return;
    const speed = 20 / approach;
    this.speed = speed;
    const scrollFn = this.scrollFn || IDENTITY_SCROLL;
    const scrollNow = scrollFn(songTime);
    const camQ = this.camera.quaternion;
    // Refresh the camera frustum so off-screen note views can be skipped.
    this.camera.updateMatrixWorld();
    this._projScreenMatrix.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._projScreenMatrix);

    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      if (n._scrollFn !== scrollFn) {
        n._scrollFn = scrollFn;
        n.scrollT = scrollFn(n.t);
        n.scrollEnd = n.type === 'hold' ? scrollFn(n.end) : n.scrollT;
      }
      const dtNote = n.t - songTime;
      const dtScroll = n.scrollT - scrollNow;
      if (!n.spawned && dtScroll <= approach + 0.35) {
        n.spawned = true;
        if (n.skipView || (n.judged && !n.holdActive)) {
          n.skipView = false;
          continue;
        }
        n.view = this._createView(n);
        if (n.type === 'hold' && n.holdActive) n.view.holding = true;
      }
      if (!n.spawned) {
        if (dtScroll > approach + 0.8) break;
        continue;
      }
      const view = n.view;
      if (!view) continue;

      // Failed holds stay frozen in place as translucent ghosts while fading
      // out, instead of instantly disappearing.
      if (view.fading) {
        const fade = view.fading;
        fade.elapsed += dt;
        const p = Math.min(1, fade.elapsed / fade.duration);
        const alpha = HOLD_FAIL_FADE_ALPHA * (1 - p);
        for (const item of fade.items) item.mat.opacity = item.base * alpha;
        if (p >= 1) this.removeNote(n);
        continue;
      }

      const z = HIT_Z - dtScroll * speed;
      const x = n.type === 'swipeL' || n.type === 'swipeR' || n.type === 'beam' ? 0 : LANE_X[n.lane];
      const bob = (n.type === 'tap' || n.type === 'hold') ? Math.sin(time * 3.2 + n.lane * 1.7) * 0.025 : 0;
      const hitProx = Math.exp(-Math.pow(dtNote / 0.16, 2));
      const popScale = 1 + hitProx * 0.09;

      const headZ = z + (hitProx * 0.04);
      view.group.position.set(x, NOTE_Y + bob, headZ);
      view.group.quaternion.copy(camQ);
      view.group.scale.setScalar(popScale);

      // Hide views that are completely outside the camera frustum.
      const wideNote = n.type === 'swipeL' || n.type === 'swipeR' || n.type === 'beam';
      // A hold's body spans back to its tail, so include that span in its bounds.
      let boundsZ = headZ;
      let boundsRadius = wideNote ? 5.4 : 1.55;
      let holdLength = 0;
      let holdTailZ = headZ;
      if (n.type === 'hold') {
        holdTailZ = HIT_Z - (n.scrollEnd - scrollNow) * speed;
        const heldHeadZ = n.holdActive ? HIT_Z + 0.02 : headZ;
        holdLength = Math.max(0.04, heldHeadZ - holdTailZ);
        boundsZ = (heldHeadZ + holdTailZ) * 0.5;
        boundsRadius = Math.max(1.55, holdLength * 0.5 + 0.8);
      }
      this._cullSphere.center.set(x, NOTE_Y, boundsZ);
      this._cullSphere.radius = boundsRadius;
      const viewVisible = this._frustum.intersectsSphere(this._cullSphere);
      view.group.visible = viewVisible;

      if (n.type === 'swipeL' || n.type === 'swipeR') {
        if (viewVisible) {
          // Animated arrow guides flowing in the swipe direction.
          const dir = view.dir;
          for (const a of view.arrows) {
            const phase = (time * 1.55 + a.offset) % 1;
            const span = (LANE_HALF + 0.32);
            const ax = dir > 0 ? -span + phase * span * 2 : span - phase * span * 2;
            const ay = 1.55 + Math.sin(phase * Math.PI) * 0.16;
            a.mesh.position.set(ax, ay, 0.1);
            const s = 0.62 + Math.sin(phase * Math.PI) * 0.24;
            a.mesh.scale.set(s * dir, s, 1);
            a.mat.opacity = 0.2 + Math.pow(Math.sin(phase * Math.PI), 0.6) * 0.8;
          }
        }
      } else if (n.type === 'beam') {
        if (viewVisible) {
          view.wall.scale.y = 1 + 0.07 * Math.sin(time * 6.0);
          view.wall.material.opacity = 0.5 + 0.12 * Math.sin(time * 5.0);
        }
      } else if (n.type === 'hold') {
        const tailZ = holdTailZ;
        const length = Math.max(0.04, holdLength);
        const headPinZ = HIT_Z + 0.02;
        const bodyHeadZ = n.holdActive ? headPinZ : headZ;
        const bodyMidZ = (bodyHeadZ + tailZ) * 0.5;
        view.body.position.x = x;
        view.body.position.y = NOTE_Y + bob;
        view.body.position.z = bodyMidZ;
        view.body.scale.set(HOLD_BODY_W, length, 1);
        view.bodyTex.repeat.set(1, Math.max(0.15, length / 1.3));
        view.bodyTex.offset.y = -(time * 0.85) % 1;
        view.bodyMat.opacity = n.holdActive ? 0.95 + 0.05 * Math.sin(time * 18) : 0.8;

        // Body and tail are separate world-space meshes, so cull each on its own.
        this._cullSphere.center.set(x, NOTE_Y, bodyMidZ);
        this._cullSphere.radius = Math.max(0.9, length * 0.5 + 0.5);
        view.body.visible = this._frustum.intersectsSphere(this._cullSphere);

        view.tail.position.set(x, NOTE_Y + bob, tailZ);
        view.tail.quaternion.copy(camQ);
        const tailProx = Math.exp(-Math.pow((n.end - songTime) / 0.16, 2));
        view.tail.scale.setScalar(0.86 + tailProx * 0.1);
        view.tailGlow.rotation.z = 0;

        this._cullSphere.center.set(x, NOTE_Y, tailZ);
        this._cullSphere.radius = 1.55;
        view.tail.visible = this._frustum.intersectsSphere(this._cullSphere);

        // Head bar stays visible (pinned to receptor while held).
        if (n.holdActive) {
          view.group.position.z = headPinZ;
          view.main.scale.setScalar(1.02 + 0.05 * Math.sin(time * 20));
          view.glow.scale.setScalar(1.15);
        }
      }

      // Remove views well behind the judgment line.
      const endT = n.type === 'hold' ? n.end : n.t;
      if (songTime - endT > 0.75 && !n.holdActive) {
        this.removeNote(n);
      }
    }
  }

  removeNote(n) {
    const view = this.views.get(n);
    if (view) {
      this._destroyView(view);
      this.views.delete(n);
    }
    n.view = null;
    n.spawned = true;
  }

  onHit(note) {
    const view = this.views.get(note);
    if (!view) return;
    if (note.type === 'hold') {
      // Body remains, head shrinks into the receptor, tail keeps approaching.
      return;
    }
    this.removeNote(note);
  }

  startHold(note) {
    const view = this.views.get(note);
    if (view) view.holding = true;
  }

  /**
   * Failed hold notes fade out while staying visible and translucent instead
   * of popping away immediately.  Materials are cloned per view so shared
   * lane materials used by other notes are never dimmed.
   */
  _failHold(note) {
    if (note.type !== 'hold') { this.removeNote(note); return; }
    const view = this.views.get(note);
    if (!view || view.fading) return;

    const items = [];
    const oldBodyMat = view.bodyMat;
    const cloneMaterial = (mesh) => {
      if (!mesh || !mesh.material || Array.isArray(mesh.material)) return;
      const src = mesh.material;
      const mat = src.clone();
      mat.transparent = true;
      mesh.material = mat;
      if (mesh === view.body) view.bodyMat = mat;
      items.push({ mat, base: typeof src.opacity === 'number' ? src.opacity : 1 });
    };
    view.group.traverse((o) => { if (o.isMesh) cloneMaterial(o); });
    if (view.body) {
      cloneMaterial(view.body);
      // The failed hold now owns a cloned body material; release the original.
      oldBodyMat?.dispose?.();
    }
    if (view.tail) view.tail.traverse((o) => { if (o.isMesh) cloneMaterial(o); });

    view.fading = { elapsed: 0, duration: HOLD_FAIL_FADE_TIME, items };
    for (const item of items) item.mat.opacity = item.base * HOLD_FAIL_FADE_ALPHA;
  }

  onMiss(note) {
    if (note.type === 'hold') {
      this._failHold(note);
      return;
    }
    this.removeNote(note);
  }

  breakHold(note) {
    this._failHold(note);
  }

  endHold(note) {
    this.removeNote(note);
  }
}
