import * as THREE from 'three';
import { Toon } from './toon.js';
import { FX } from './fx.js';
import { getPower } from './data.js';
import { ARENA_RADIUS, surfaceHeight, isWater, isOnBridge, riverTop, riverBottom } from './world.js';
import { audio } from './audio.js';
import { glowTexture, sparkTexture, petalTexture } from './textures.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
const rnd = (a, b) => a + Math.random() * (b - a);
const choose = (arr) => arr[Math.floor(Math.random() * arr.length)];

const DIFFICULTY = {
  easy: { react: 0.42, aggression: 0.5, damage: 0.82, speed: 0.9, tick: 1.3, dodge: 0.2 },
  normal: { react: 0.25, aggression: 0.75, damage: 1, speed: 1, tick: 1, dodge: 0.42 },
  hard: { react: 0.14, aggression: 0.94, damage: 1.08, speed: 1.08, tick: 0.8, dodge: 0.66 },
};

export class Game {
  constructor({ scene, world, ui }) {
    this.scene = scene;
    this.world = world;
    this.ui = ui;
    this.fx = new FX(scene);
    this.fighters = [];
    this.projectiles = [];
    this.meteors = [];
    this.schedules = [];
    this.keys = new Set();
    this.edges = new Set();
    this.touchQueue = new Set();
    this.touchAxes = { x: 0, z: 0 };
    this.time = 0;
    this.realTime = 0;
    this.state = 'idle';
    this.timeScale = 1;
    this.hitstop = 0;
    this.paused = false;
    this.round = 1;
    this.timer = 60;
    this.introT = 0;
    this.koT = 0;
    this.matchEndT = 0;
    this.mode = 'solo';
    this.difficulty = 'normal';
    this.shownRound = 0;
    this.resultsShown = false;
    this.roundWinner = null;
    this._boundKeyDown = this._onKeyDown.bind(this);
    this._boundKeyUp = this._onKeyUp.bind(this);
    window.addEventListener('keydown', this._boundKeyDown);
    window.addEventListener('keyup', this._boundKeyUp);
  }

  // =========================================================================
  // lifecycle
  // =========================================================================
  start(configs, opts = {}) {
    this.disposeFighters();
    this.fx.clear();
    this.projectiles.length = 0;
    this.meteors.length = 0;
    this.schedules.length = 0;
    this.configs = configs;
    this.mode = opts.mode || 'solo';
    this.difficulty = opts.difficulty || 'normal';
    this.state = 'intro';
    this.round = 1;
    this.timer = 60;
    this.timeScale = 1;
    this.hitstop = 0;
    this.paused = false;
    this.resultsShown = false;
    this.roundWinner = null;
    this.ui.setupFight(configs, this.mode);
    this.fighters = configs.map((cfg, i) => this._makeFighter(cfg, i, i === 0 || this.mode === '2p' ? 'human' : 'cpu'));
    this.beginRound(true);
  }

  rematch() {
    if (!this.configs) return;
    const configs = this.configs;
    const mode = this.mode;
    const difficulty = this.difficulty;
    this.start(configs, { mode, difficulty });
  }

  setWorld(world) {
    this.state = 'idle';
    this.disposeFighters();
    this.fx.clear();
    this.projectiles.length = 0;
    this.meteors.length = 0;
    this.schedules.length = 0;
    this.world = world;
    this.scene = world.scene;
    this.fx = new FX(world.scene);
    this.timeScale = 1;
    this.hitstop = 0;
    this.paused = false;
  }

  stop() {
    this.state = 'idle';
    this.disposeFighters();
    this.fx.clear();
    this.projectiles.length = 0;
    this.meteors.length = 0;
    this.schedules.length = 0;
  }

  dispose() {
    this.stop();
    window.removeEventListener('keydown', this._boundKeyDown);
    window.removeEventListener('keyup', this._boundKeyUp);
  }

  disposeFighters() {
    for (const f of this.fighters) {
      f.toon.dispose();
    }
    this.fighters = [];
  }

  _makeFighter(config, index, control) {
    const toon = new Toon(config);
    const spawn = this.world.spawns[index];
    toon.group.position.set(spawn.x, 0, spawn.z);
    const other = this.world.spawns[1 - index];
    const facing = Math.atan2(other.x - spawn.x, other.z - spawn.z);
    toon.group.rotation.y = facing;
    toon.setBaseMood('neutral');
    this.scene.add(toon.group);
    const f = {
      index, config, toon, control,
      pos: toon.group.position,
      vel: new THREE.Vector3(),
      facing,
      hp: 100, maxHp: 100, energy: 35,
      wins: 0,
      grounded: true, jumpCount: 2, coyote: 0,
      attack: null, attackCd: 0, attackBuffer: false,
      comboStep: 0, comboHitTimer: 0, comboDealt: 0, comboTimer: 0,
      castTimer: 0, castStyle: 'raise', castPower: null,
      hurt: 0, invuln: 0, slow: 0, boost: 0, stun: 0,
      dashCd: 0, dashT: 0, ghostT: 0,
      ko: false, victory: false, pendingKO: false,
      waterCd: 0, landT: 0, water: false,
      readyAnnounced: false,
      tauntTimer: rnd(8, 15),
      stats: { damage: 0, orbs: 0, maxCombo: 0, hits: 0, casts: 0 },
      ai: { moveX: 0, moveZ: 0, jump: false, attack: false, dash: false, special: false, timer: 0, strafe: 1, mode: 'approach' },
      aiThink: 0,
      power: getPower(config.power),
    };
    return f;
  }

  beginRound(first = false) {
    this.state = 'intro';
    this.introT = 3.5;
    this.timer = 60;
    this.koT = 0;
    this.timeScale = 1;
    this.hitstop = 0;
    this.shownRound = 0;
    this.resultsShown = false;
    this.roundWinner = null;
    this.projectiles.length = 0;
    this.meteors.length = 0;
    this.schedules.length = 0;
    this.fx.clear();
    for (const p of this.world.orbs) {
      p.active = true;
      p.group.visible = true;
      p.spawnT = 1;
      p.respawn = 0;
    }
    for (const p of this.world.pads) p.cool = 0;
    this.fighters.forEach((f, i) => {
      const spawn = this.world.spawns[i];
      f.pos.set(spawn.x, 0, spawn.z);
      f.vel.set(0, 0, 0);
      f.hp = f.maxHp;
      f.energy = 35;
      f.toon.group.visible = true;
      f.ko = false;
      f.victory = false;
      f.pendingKO = false;
      f.hurt = 0;
      f.invuln = 0;
      f.slow = 0;
      f.boost = 0;
      f.stun = 0;
      f.castTimer = 0;
      f.castPower = null;
      f.attack = null;
      f.attackCd = 0;
      f.attackBuffer = false;
      f.comboStep = 0;
      f.comboDealt = 0;
      f.comboTimer = 0;
      f.comboHitTimer = 0;
      f.dashCd = 0;
      f.dashT = 0;
      f.grounded = true;
      f.jumpCount = 2;
      f.readyAnnounced = false;
      f.waterCd = 0;
      f.tauntTimer = rnd(9, 16);
      f.toon.resetPose();
      f.toon.setBaseMood(first ? 'neutral' : 'neutral');
      f.toon.setPowerAura(false);
      f.toon.group.rotation.y = f.facing = Math.atan2(
        this.world.spawns[1 - i].x - spawn.x,
        this.world.spawns[1 - i].z - spawn.z,
      );
    });
    this.ui.setRound(this.round, this.fighters);
    this.ui.updateHud(this.fighters, this.timer, this.round);
    this.ui.setHudVisible(true);
    this.ui.say(0, this.fighters[0]?.config ? this.personalityLine(this.fighters[0]) : '');
    audio.roundStart();
  }

  personalityLine(f) {
    const lines = {
      cheery: ['Let\'s have fun!', 'Yay, a fight!', 'Here I go!'],
      dreamy: ['Mmm... hello.', 'Five more minutes...', 'I\'ll try...'],
      mischief: ['Hehe, ready?', 'Catch me~', 'Nya nya!'],
      grumpy: ['Hmph.', 'Don\'t hold back.', 'Tch. Let\'s go.'],
    };
    return choose(lines[f.config.personality] || lines.cheery);
  }

  // =========================================================================
  // input
  // =========================================================================
  _onKeyDown(e) {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    this.keys.add(e.code);
    this.edges.add(e.code);
  }

  _onKeyUp(e) {
    this.keys.delete(e.code);
  }

  setTouchAxes(x, z) {
    this.touchAxes.x = clamp(x, -1, 1);
    this.touchAxes.z = clamp(z, -1, 1);
  }

  pressTouch(action) {
    this.touchQueue.add(action);
  }

  _humanInput(f) {
    const p1 = f.index === 0;
    let mx = 0;
    let mz = 0;
    let jump = false;
    let attack = false;
    let special = false;
    let dash = false;
    if (p1) {
      if (this.keys.has('KeyA')) mx -= 1;
      if (this.keys.has('KeyD')) mx += 1;
      if (this.keys.has('KeyW')) mz -= 1;
      if (this.keys.has('KeyS')) mz += 1;
      if (this.touchAxes.x || this.touchAxes.z) {
        mx = this.touchAxes.x;
        mz = this.touchAxes.z;
      }
      jump = this.edges.has('Space') || this.touchQueue.has('jump');
      attack = this.edges.has('KeyF') || this.edges.has('KeyJ') || this.touchQueue.has('attack');
      special = this.edges.has('KeyG') || this.edges.has('KeyK') || this.touchQueue.has('special');
      dash = this.edges.has('ShiftLeft') || this.edges.has('ShiftRight') || this.touchQueue.has('dash');
    } else {
      if (this.keys.has('ArrowLeft')) mx -= 1;
      if (this.keys.has('ArrowRight')) mx += 1;
      if (this.keys.has('ArrowUp')) mz -= 1;
      if (this.keys.has('ArrowDown')) mz += 1;
      jump = this.edges.has('Slash');
      attack = this.edges.has('Comma');
      special = this.edges.has('Period');
      dash = this.edges.has('ShiftRight');
    }
    return { mx, mz, jump, attack, special, dash };
  }

  // =========================================================================
  // AI
  // =========================================================================
  _aiInput(f, opp, dt) {
    const D = DIFFICULTY[this.difficulty] || DIFFICULTY.normal;
    const inp = { mx: 0, mz: 0, jump: false, attack: false, special: false, dash: false };
    if (f.ko || f.hurt > 0.2) return inp;
    const dist = Math.hypot(opp.pos.x - f.pos.x, opp.pos.z - f.pos.z);
    f.aiThink -= dt;
    if (f.aiThink <= 0) {
      f.aiThink = D.react * rnd(0.7, 1.3);
      const ai = f.ai;
      ai.jump = false;
      ai.attack = false;
      ai.dash = false;
      ai.special = false;
      ai.mode = 'approach';
      // special
      if (f.energy >= 100 && dist < 12 && f.castTimer <= 0) {
        ai.special = true;
        ai.mode = 'hold';
      } else if (opp.castTimer > 0 && dist < 4 && Math.random() < D.dodge) {
        ai.mode = 'flee';
        ai.dash = Math.random() < 0.5;
      } else if (f.hp < 30 && dist < 4) {
        ai.mode = Math.random() < 0.6 ? 'flee' : 'approach';
      } else if (dist > 2.7) {
        ai.mode = 'approach';
        if (dist > 6 && Math.random() < 0.28) ai.dash = true;
      } else {
        if (Math.random() < D.aggression) ai.attack = true;
        if (Math.random() < 0.2) ai.mode = 'flee';
      }
      if (Math.random() < 0.04) ai.jump = true;
      if (Math.random() < 0.3) ai.strafe = Math.random() < 0.5 ? -1 : 1;
      // seek orbs
      if (dist > 2.6 && (f.energy < 65 || f.hp < 45)) {
        let best = null;
        let bestD = 15;
        for (const o of this.world.orbs) {
          if (!o.active) continue;
          const d = Math.hypot(o.x - f.pos.x, o.z - f.pos.z);
          if (d < bestD && (o.kind === 'power' || f.hp < 45)) {
            best = o;
            bestD = d;
          }
        }
        if (best) {
          ai.orb = best;
          ai.mode = 'orb';
        } else ai.orb = null;
      } else ai.orb = null;
    }
    const ai = f.ai;
    let tx = opp.pos.x;
    let tz = opp.pos.z;
    if (ai.mode === 'orb' && ai.orb?.active) {
      tx = ai.orb.x;
      tz = ai.orb.z;
    }
    if (ai.mode === 'flee') {
      tx = f.pos.x - (opp.pos.x - f.pos.x);
      tz = f.pos.z - (opp.pos.z - f.pos.z);
    } else if (ai.mode === 'hold') {
      tx = f.pos.x;
      tz = f.pos.z;
    }
    // route across the bridge if separated by the river
    const mySouth = f.pos.z > riverBottom(f.pos.x);
    const opSouth = opp.pos.z > riverBottom(opp.pos.x);
    const myNorth = f.pos.z < riverTop(f.pos.x);
    const opNorth = opp.pos.z < riverTop(opp.pos.x);
    if (((mySouth && opNorth) || (myNorth && opSouth)) && ai.mode !== 'flee') {
      if (Math.abs(f.pos.x) > 1.4 || Math.abs(f.pos.z) > 9) {
        tx = 0;
        tz = f.pos.z > 0 ? 7.5 : -7.5;
      }
    }
    let dx = tx - f.pos.x;
    let dz = tz - f.pos.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    if (ai.mode === 'approach' || ai.mode === 'orb') {
      const strafeAmt = 0.3 * ai.strafe;
      dx += -dz * strafeAmt;
      dz += dx * strafeAmt;
    }
    inp.mx = dx;
    inp.mz = dz;
    inp.jump = ai.jump;
    inp.attack = ai.attack;
    inp.special = ai.special;
    inp.dash = ai.dash;
    if (dist < 2.4 && f.attackCd <= 0 && Math.random() < D.aggression * dt * 3) inp.attack = true;
    if (opp.pos.y > f.pos.y + 1.8 && Math.random() < 0.02) inp.jump = true;
    if (f.pos.y < -0.1 && Math.random() < 0.2) inp.jump = true;
    return inp;
  }

  // =========================================================================
  // update
  // =========================================================================
  update(dt, realDt) {
    this.realTime += realDt;
    if (this.paused || this.state === 'idle' || this.state === 'results') {
      this._updateVisualOnly(dt);
      this.edges.clear();
      this.touchQueue.clear();
      return;
    }
    this.time += dt;
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      this.fx.update(dt);
      this._updateVisualOnly(dt);
      this.ui.updateHud(this.fighters, this.timer, this.round);
      this.edges.clear();
      this.touchQueue.clear();
      return;
    }

    for (let i = this.schedules.length - 1; i >= 0; i--) {
      const s = this.schedules[i];
      s.t -= dt;
      if (s.t <= 0) {
        s.fn();
        this.schedules.splice(i, 1);
      }
    }

    if (this.state === 'intro') {
      this.introT -= dt;
      this._simulate(dt, true);
      const t = this.introT;
      if (this.shownRound === 0 && t < 3.4) {
        this.shownRound = 1;
        const sub = this.mode === '2p' ? 'LOCAL DUEL' : 'VS CPU';
        this.ui.announce(`ROUND ${this.round}`, sub, 1.1, 'round');
      }
      if (this.shownRound === 1 && t < 2.4) {
        this.shownRound = 2;
        this.ui.announce('3', '', 0.55, 'count');
        audio.tick();
      }
      if (this.shownRound === 2 && t < 1.65) {
        this.shownRound = 3;
        this.ui.announce('2', '', 0.55, 'count');
        audio.tick();
      }
      if (this.shownRound === 3 && t < 0.9) {
        this.shownRound = 4;
        this.ui.announce('1', '', 0.55, 'count');
        audio.tick();
      }
      if (t <= 0) {
        this.state = 'fight';
        this.shownRound = 5;
        this.timer = 60;
        this.ui.announce('FIGHT!', '', 0.9, 'fight');
        audio.fight();
        this.ui.setControlsHint(true);
      }
    } else if (this.state === 'fight') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.timer = 0;
        this._timeUp();
      } else {
        this._simulate(dt, false);
      }
    } else if (this.state === 'ko') {
      this.koT += realDt;
      this._simulate(dt, true);
      if (this.timeScale < 1 && this.koT > 0.9) this.timeScale = 1;
      if (this.koT > 3.0) {
        if (this.fighters.some((f) => f.wins >= 2)) {
          this.state = 'matchEnd';
          this.matchEndT = 0;
          const w = this.fighters.find((f) => f.wins >= 2);
          this.ui.announce(`${w.config.name.toUpperCase()} WINS!`, 'MATCH', 2, 'win');
          this.fx.confetti(w.pos.clone().add(new THREE.Vector3(0, 1, 0)));
          this.ui.say(w.index, choose(['Yay!', 'I did it!', 'Victory~', 'Hehe!']));
        } else {
          this.round++;
          this.state = 'roundBreak';
          this.koT = 0;
        }
      }
    } else if (this.state === 'roundBreak') {
      this.koT += realDt;
      if (this.koT > 1.1) {
        this.beginRound(false);
      }
    } else if (this.state === 'matchEnd') {
      this.matchEndT += realDt;
      this._simulate(dt, true);
      if (this.matchEndT > 2.4 && !this.resultsShown) {
        this.resultsShown = true;
        this.state = 'results';
        const winner = this.fighters.find((f) => f.wins >= 2) || this.fighters[0];
        this.ui.showResults({
          winner,
          fighters: this.fighters,
          mode: this.mode,
          round: this.round,
        });
        this.ui.setHudVisible(false);
        this.timeScale = 1;
      }
    }

    this._updateProjectiles(dt);
    this._updateMeteors(dt);
    this.fx.update(dt);
    this._updateVisualOnly(dt);
    this._updateTaunts(dt);
    this.ui.updateHud(this.fighters, this.timer, this.round);
    this.edges.clear();
    this.touchQueue.clear();
  }

  _updateVisualOnly(dt) {
    for (const f of this.fighters) {
      const opp = this.fighters[1 - f.index];
      const look = new THREE.Vector3(opp.pos.x, opp.pos.y + 1.8, opp.pos.z);
      if (f.ko && f.toon.koPose) {
        f.toon.update(dt, look);
      } else if (f.victory) {
        f.toon.update(dt, null);
      } else {
        f.toon.update(dt, look);
      }
      f.toon.motion.speed = clamp(Math.hypot(f.vel.x, f.vel.z) / 6.2, 0, 1.4);
      f.toon.motion.grounded = f.grounded;
      f.toon.motion.vy = f.vel.y;
      f.toon.motion.dash = f.dashT;
      f.toon.motion.water = f.water;
    }
  }

  _updateTaunts(dt) {
    if (this.state !== 'fight') return;
    for (const f of this.fighters) {
      f.tauntTimer -= dt;
      if (f.tauntTimer <= 0) {
        f.tauntTimer = rnd(11, 19);
        if (Math.random() < 0.55) this.ui.say(f.index, this.personalityLine(f));
      }
    }
  }

  // =========================================================================
  // simulation
  // =========================================================================
  _simulate(dt, locked) {
    const [a, b] = this.fighters;
    for (const f of this.fighters) {
      const opp = f === a ? b : a;
      this._updateFighterTimers(f, dt);
      let inp = { mx: 0, mz: 0, jump: false, attack: false, special: false, dash: false };
      if (!locked && !f.ko && !f.pendingKO && f.hurt <= 0.05 && f.stun <= 0) {
        if (f.control === 'human') inp = this._humanInput(f);
        else inp = this._aiInput(f, opp, dt);
      }
      const controlLocked = f.castTimer > 0 || f.hurt > 0 || f.stun > 0 || f.ko || f.pendingKO;
      if (!locked && !controlLocked) {
        if (inp.jump) this._jump(f);
        if (inp.dash) this._dash(f, inp);
        if (inp.attack) this._tryAttack(f);
        if (inp.special) this._trySpecial(f);
      }
      this._moveFighter(f, dt, inp, locked || controlLocked);
      this._updateAttack(f, opp, dt);
    }
    this._separateFighters(dt);
    if (!locked) {
      for (const f of this.fighters) {
        this._worldInteractions(f, dt);
      }
    }
    const dead = this.fighters.find((f) => f.pendingKO);
    if (dead && this.state === 'fight') {
      const winner = this.fighters.find((f) => f !== dead);
      this._endRound(winner, dead, 'ko');
    }
    // face each other
    for (const f of this.fighters) {
      const opp = f === a ? b : a;
      if (!f.ko) {
        const target = Math.atan2(opp.pos.x - f.pos.x, opp.pos.z - f.pos.z);
        let d = ((target - f.facing + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (d < -Math.PI) d += Math.PI * 2;
        f.facing += d * (1 - Math.exp(-12 * dt));
        f.toon.group.rotation.y = f.facing;
      }
      const ready = f.energy >= 100;
      f.toon.setPowerAura(ready && !f.ko && this.state !== 'results');
      if (ready && !f.readyAnnounced && this.state === 'fight') {
        f.readyAnnounced = true;
        this.ui.ready(f.index);
        audio.blip(1046, 0.2, 0.09, 'sine', 1.2);
      }
      if (!ready) f.readyAnnounced = false;
    }
  }

  _updateFighterTimers(f, dt) {
    f.attackCd = Math.max(0, f.attackCd - dt);
    f.dashCd = Math.max(0, f.dashCd - dt);
    f.dashT = Math.max(0, f.dashT - dt);
    f.hurt = Math.max(0, f.hurt - dt);
    f.invuln = Math.max(0, f.invuln - dt);
    f.stun = Math.max(0, f.stun - dt);
    f.slow = Math.max(0, f.slow - dt);
    f.boost = Math.max(0, f.boost - dt);
    f.comboTimer = Math.max(0, f.comboTimer - dt);
    f.comboHitTimer = Math.max(0, f.comboHitTimer - dt);
    f.castTimer = Math.max(0, f.castTimer - dt);
    f.waterCd = Math.max(0, f.waterCd - dt);
    if (f.comboTimer <= 0) f.comboDealt = 0;
    if (f.attack) {
      f.attack.t += dt;
    }
  }

  _jump(f) {
    const grounded = f.grounded || f.coyote > 0;
    if (grounded) {
      f.vel.y = 8.8;
      f.grounded = false;
      f.coyote = 0;
      f.jumpCount = 1;
      f.toon.setMood('surprised', 0.2);
      audio.jump();
      this.fx.petals(f.pos.clone().add(new THREE.Vector3(0, 0.1, 0)), 0xffc9dc, 5);
    } else if (f.jumpCount < 2) {
      f.vel.y = 8.2;
      f.jumpCount = 2;
      f.toon.flipT = 0.6;
      audio.doubleJump();
      this.fx.ring(f.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), 0xbfefff, { from: 0.3, to: 1.4, vertical: true, life: 0.4 });
      this.fx.petals(f.pos.clone().add(new THREE.Vector3(0, 0.4, 0)), 0xc9e8ff, 6);
    }
  }

  _dash(f, inp) {
    if (f.dashCd > 0) return;
    let dx = inp.mx;
    let dz = inp.mz;
    if (!dx && !dz) {
      dx = Math.sin(f.facing);
      dz = Math.cos(f.facing);
    }
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    f.vel.x = dx * 14;
    f.vel.z = dz * 14;
    f.dashT = 0.18;
    f.dashCd = 1.05;
    f.ghostT = 0;
    f.invuln = Math.max(f.invuln, 0.12);
    f.toon.setMood('determined', 0.4);
    audio.whoosh();
    this.fx.ghost(f.toon, 0xa6e8ff);
    this.fx.petals(f.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), 0xffffff, 4);
  }

  _tryAttack(f) {
    if (f.castTimer > 0 || f.hurt > 0.1 || f.stun > 0) return;
    if (f.attack) {
      if (f.attack.t > 0.12) f.attackBuffer = true;
      return;
    }
    if (f.attackCd > 0) return;
    const step = f.comboHitTimer > 0 ? f.comboStep % 3 : 0;
    const type = step === 0 ? 'punch' : step === 1 ? 'hook' : 'kick';
    f.attack = { type, t: 0, hit: false };
    f.comboStep = step + 1;
    f.toon.playAttack(type);
    f.attackCd = type === 'kick' ? 0.5 : 0.34;
    audio.whoosh();
    const front = new THREE.Vector3(Math.sin(f.facing), 0, Math.cos(f.facing));
    this.fx.slash(
      f.pos.clone().add(front.multiplyScalar(1.1)).add(new THREE.Vector3(0, 1.25, 0)),
      f.facing,
      type === 'kick' ? 0xffe08a : 0xbfefff,
      { scale: type === 'kick' ? 1.2 : 0.85, life: 0.24 },
    );
  }

  _updateAttack(f, opp, dt) {
    f.attackBuffer = f.attackBuffer && f.attack ? f.attackBuffer : f.attackBuffer;
    if (!f.attack) {
      if (f.attackBuffer) {
        f.attackBuffer = false;
        this._tryAttack(f);
      }
      return;
    }
    const a = f.attack;
    const durations = { punch: 0.36, hook: 0.4, kick: 0.52 };
    const active = {
      punch: [0.09, 0.2],
      hook: [0.11, 0.23],
      kick: [0.16, 0.32],
    }[a.type];
    if (!a.hit && a.t >= active[0] && a.t <= active[1]) {
      const dx = opp.pos.x - f.pos.x;
      const dz = opp.pos.z - f.pos.z;
      const dist = Math.hypot(dx, dz);
      const range = a.type === 'kick' ? 2.9 : 2.35;
      const fwdx = Math.sin(f.facing);
      const fwdz = Math.cos(f.facing);
      const dot = dist > 0.001 ? (dx / dist) * fwdx + (dz / dist) * fwdz : 1;
      const vertical = Math.abs(opp.pos.y - f.pos.y) < 1.55;
      if (dist < range && dot > 0.1 && vertical && !opp.ko) {
        a.hit = true;
        const damage = (a.type === 'punch' ? 6 : a.type === 'hook' ? 7.5 : 10.5) * (f.control === 'cpu' ? DIFFICULTY[this.difficulty].damage : 1);
        const dir = new THREE.Vector3(dx, 0, dz).normalize();
        const heavy = a.type === 'kick';
        this._dealDamage(f, opp, damage, {
          dir,
          kb: heavy ? 7.5 : 3.6,
          up: heavy ? 4.4 : 1.2,
          shake: heavy ? 0.65 : 0.32,
          color: heavy ? 0xffe08a : 0xfff0cf,
          heavy,
          source: 'melee',
        });
        f.attackCd = Math.max(f.attackCd, 0.32);
      }
    }
    if (a.t > (durations[a.type] || 0.4)) {
      f.attack = null;
      f.comboHitTimer = Math.max(f.comboHitTimer, 0.14);
    }
  }

  _trySpecial(f) {
    if (f.energy < 100 || f.castTimer > 0 || f.ko || f.hurt > 0.2 || f.stun > 0) return;
    f.energy = 0;
    f.readyAnnounced = false;
    const power = f.power;
    f.castTimer = power.duration + 0.12;
    f.castStyle = power.style;
    f.castPower = power;
    f.invuln = Math.max(f.invuln, 0.55);
    f.vel.x *= 0.2;
    f.vel.z *= 0.2;
    f.stats.casts++;
    f.toon.playCast(power.style, power.duration);
    this.ui.cutin?.(f.index, power);
    this.ui.flash(power.css, 0.22);
    this.ui.say(f.index, choose(['Here goes!', 'Take this!', 'Haaaa!', 'Watch me!']));
    audio.cast(power.id);
    // Hold the fighters briefly so the cut-in can land before the power fires.
    this.hitstop = Math.max(this.hitstop, 0.55);
    this.fx.powerCharge(f.pos.clone().add(new THREE.Vector3(0, 0, 0)), power.color);
    if (f.toon.auraGroup) f.toon.auraGroup.visible = false;
    this._schedule(0.42, () => {
      if (this.state === 'results' || this.state === 'idle') return;
      this._executePower(f, power);
    });
  }

  _schedule(t, fn) {
    this.schedules.push({ t, fn });
  }

  _executePower(f, power) {
    const opp = this.fighters[1 - f.index];
    const center = f.pos.clone().add(new THREE.Vector3(0, 1.1, 0));
    const forward = new THREE.Vector3(Math.sin(f.facing), 0, Math.cos(f.facing));
    const aimAtOpp = () => new THREE.Vector3(opp.pos.x, opp.pos.y + 1.1, opp.pos.z);
    switch (power.id) {
      case 'foxfire': {
        for (let i = 0; i < 3; i++) {
          this._schedule(i * 0.13, () => {
            const start = center.clone().add(forward.clone().multiplyScalar(0.7));
            start.x += (i - 1) * 0.35;
            this._spawnProjectile({
              group: this._makeOrbMesh(0xff9a52, 0.3, 0xffe0a0),
              start,
              vel: forward.clone().multiplyScalar(11),
              target: opp,
              owner: f,
              damage: 8.5,
              radius: 0.65,
              speed: 11,
              homing: 2.6,
              life: 3.2,
              color: 0xff9a52,
              ignite: true,
              source: 'foxfire',
            });
          });
        }
        break;
      }
      case 'sakura': {
        const tick = (n) => {
          if (this.state === 'results' || this.state === 'idle') return;
          this.fx.ring(f.pos.clone().add(new THREE.Vector3(0, 0.1, 0)), 0xff8fbf, {
            from: 0.4 + n * 0.5, to: 2.2 + n * 0.7, life: 0.55, opacity: 0.7,
          });
          this.fx.petals(f.pos.clone().add(new THREE.Vector3(0, 0.8 + n * 0.4, 0)), 0xffb3cd, 16, { dir: forward });
          this.fx.burst(f.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0xffc4dc, {
            count: 6, speed: 3, size: 0.3, life: 0.7, up: 1.5,
          });
        };
        for (let i = 0; i < 4; i++) this._schedule(i * 0.16, () => tick(i));
        f.hp = Math.min(f.maxHp, f.hp + 12);
        this.ui.floater(f.pos.clone().add(new THREE.Vector3(0, 2.7, 0)), '+12', 'heal');
        audio.heal();
        const dist = Math.hypot(opp.pos.x - f.pos.x, opp.pos.z - f.pos.z);
        if (dist < 5.6) {
          const dir = new THREE.Vector3(opp.pos.x - f.pos.x, 0, opp.pos.z - f.pos.z).normalize();
          this._dealDamage(f, opp, 16, {
            dir, kb: 6, up: 5.5, shake: 0.7, color: 0xff8fbf, source: 'power',
          });
        }
        break;
      }
      case 'thunder': {
        const strikePos = new THREE.Vector3(opp.pos.x, 0.1, opp.pos.z);
        this.fx.ring(strikePos, 0xffd84d, { from: 0.3, to: 3.3, life: 0.85, opacity: 0.6 });
        this.fx.sprite(glowTexture(0xffe27a), 0xffe27a, strikePos.clone().add(new THREE.Vector3(0, 0.4, 0)), {
          scale: 3, from: 1, to: 4, life: 0.7, opacity: 0.5,
        });
        this._schedule(0.42, () => {
          if (this.state === 'results' || this.state === 'idle') return;
          const p = new THREE.Vector3(opp.pos.x, 0.1, opp.pos.z);
          this.fx.lightning(p, 0xfff0a0, { height: 16, radius: 3.8, life: 0.5 });
          this.ui.flash('#fff2a8', 0.5);
          this.ui.shake(1.1);
          audio.powerHit();
          const dist = Math.hypot(opp.pos.x - p.x, opp.pos.z - p.z);
          if (dist < 3.8) {
            this._dealDamage(f, opp, 22, {
              dir: new THREE.Vector3(0, 0, 0.001), kb: 2.5, up: 6.5, shake: 1.1,
              color: 0xffd84d, source: 'power', stun: 0.85,
            });
          }
        });
        break;
      }
      case 'frost': {
        const g = new THREE.Group();
        const shardMat = new THREE.MeshBasicMaterial({ color: 0xbfefff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending });
        for (let i = 0; i < 7; i++) {
          const shard = new THREE.Mesh(new THREE.ConeGeometry(0.18 + Math.random() * 0.14, 0.9 + Math.random() * 0.7, 5), shardMat);
          shard.rotation.x = Math.PI / 2;
          shard.rotation.z = rnd(0, 3);
          shard.position.set(rnd(-1.2, 1.2), rnd(-0.1, 0.9), rnd(-0.6, 0.6));
          g.add(shard);
        }
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(0x8fe6ff), color: 0x8fe6ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 }));
        glow.scale.set(2.6, 2.6, 1);
        g.add(glow);
        g.position.copy(center).add(forward.clone().multiplyScalar(1));
        this.fx.spawnIceSpikes?.(f.pos);
        this._spawnProjectile({
          group: g,
          start: g.position.clone(),
          vel: forward.clone().multiplyScalar(10),
          target: opp,
          owner: f,
          damage: 15,
          radius: 1.7,
          speed: 10,
          homing: 0,
          life: 2,
          color: 0x8fe6ff,
          slow: 2.8,
          source: 'frost',
        });
        for (let i = 0; i < 8; i++) {
          this._schedule(i * 0.045, () => {
            const p = f.pos.clone().add(forward.clone().multiplyScalar(0.8 + i * 0.55));
            p.y = 0.15;
            this.fx.burst(p, 0xc9f4ff, { count: 3, speed: 2, size: 0.25, life: 0.4, up: 1 });
          });
        }
        audio.cast('frost');
        break;
      }
      case 'angel': {
        f.hp = Math.min(f.maxHp, f.hp + 26);
        this.ui.floater(f.pos.clone().add(new THREE.Vector3(0, 2.8, 0)), '+26', 'heal');
        this.ui.flash('#fff3c4', 0.25);
        audio.heal();
        this.fx.beam(f.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), f.pos.clone().add(new THREE.Vector3(0, 14, 0)), 0xffe39a, { width: 0.35, life: 0.8 });
        for (let i = 0; i < 4; i++) {
          this._schedule(i * 0.11, () => {
            this.fx.ring(f.pos.clone().add(new THREE.Vector3(0, 0.15 + i * 0.6, 0)), 0xffe39a, {
              from: 0.4, to: 2.6 + i * 0.8, life: 0.6, opacity: 0.7,
            });
            this.fx.petals(f.pos.clone().add(new THREE.Vector3(0, 1 + i * 0.5, 0)), 0xfff0c4, 10, { dir: new THREE.Vector3(0, 1, 0) });
          });
        }
        const dist = Math.hypot(opp.pos.x - f.pos.x, opp.pos.z - f.pos.z);
        if (dist < 5.5) {
          const dir = new THREE.Vector3(opp.pos.x - f.pos.x, 0, opp.pos.z - f.pos.z).normalize();
          this._dealDamage(f, opp, 12, { dir, kb: 4, up: 2, shake: 0.5, color: 0xffe39a, source: 'power' });
        }
        break;
      }
      case 'shadow': {
        f.invuln = Math.max(f.invuln, 1.2);
        this.fx.burst(center, 0xa97bff, { count: 22, speed: 4, size: 0.5, life: 0.7, up: 1 });
        this.fx.ghost(f.toon, 0xa97bff);
        f.toon.group.visible = false;
        this._schedule(0.3, () => {
          if (this.state === 'results' || this.state === 'idle') return;
          const oppFwd = new THREE.Vector3(Math.sin(opp.facing), 0, Math.cos(opp.facing));
          let bx = opp.pos.x - oppFwd.x * 1.9;
          let bz = opp.pos.z - oppFwd.z * 1.9;
          const r = Math.hypot(bx, bz);
          if (r > ARENA_RADIUS - 0.8) {
            bx = (bx / r) * (ARENA_RADIUS - 0.8);
            bz = (bz / r) * (ARENA_RADIUS - 0.8);
          }
          f.pos.x = bx;
          f.pos.z = bz;
          f.toon.group.visible = true;
          f.toon.group.rotation.y = f.facing = Math.atan2(opp.pos.x - f.pos.x, opp.pos.z - f.pos.z);
          this.fx.ghost(f.toon, 0xa97bff);
          this.fx.burst(f.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), 0xa97bff, { count: 16, speed: 5, size: 0.45, life: 0.6, up: 1 });
          for (let i = 0; i < 3; i++) {
            this._schedule(i * 0.05, () => {
              this.fx.slash(opp.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), f.facing, 0xa97bff, { scale: 1.3, life: 0.3 });
            });
          }
          const dist = Math.hypot(opp.pos.x - f.pos.x, opp.pos.z - f.pos.z);
          if (dist < 3.3) {
            const dir = new THREE.Vector3(opp.pos.x - f.pos.x, 0, opp.pos.z - f.pos.z).normalize();
            this._dealDamage(f, opp, 20, {
              dir, kb: 7, up: 4, shake: 0.9, color: 0xa97bff, source: 'power', stun: 0.3,
            });
          }
          this.ui.flash('#a97bff', 0.3);
          audio.powerHit();
        });
        break;
      }
      case 'mochi': {
        for (let i = 0; i < 6; i++) {
          this._schedule(0.1 + i * 0.14, () => {
            if (this.state === 'results' || this.state === 'idle') return;
            const tx = clamp(opp.pos.x + rnd(-2.2, 2.2), -ARENA_RADIUS + 2, ARENA_RADIUS - 2);
            const tz = clamp(opp.pos.z + rnd(-2.2, 2.2), -ARENA_RADIUS + 2, ARENA_RADIUS - 2);
            this._spawnMeteor(tx, tz, f, {
              color: 0xffe0c2, damage: 5.5, radius: 1.9, kind: 'mochi', height: 11,
            });
          });
        }
        audio.cast('mochi');
        break;
      }
      case 'star': {
        for (let i = 0; i < 10; i++) {
          this._schedule(0.08 + i * 0.11, () => {
            if (this.state === 'results' || this.state === 'idle') return;
            // Keep the shower feeling wide while still landing a reliable
            // cluster on the opponent instead of whiffing the whole meter.
            const spread = i < 5 ? 2.2 : 4.2;
            const tx = clamp(opp.pos.x + rnd(-spread, spread), -ARENA_RADIUS + 2, ARENA_RADIUS - 2);
            const tz = clamp(opp.pos.z + rnd(-spread, spread), -ARENA_RADIUS + 2, ARENA_RADIUS - 2);
            this._spawnMeteor(tx, tz, f, {
              color: 0x8eb8ff, damage: 5, radius: 2.1, kind: 'star', height: 12,
            });
          });
        }
        audio.cast('star');
        break;
      }
      default:
        break;
    }
  }

  _makeOrbMesh(color, size, glowColor = color) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(size, 12, 9), new THREE.MeshBasicMaterial({ color: 0xfffaf0 }));
    g.add(core);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(size * 1.35, 12, 9), new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    g.add(shell);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(glowColor), color: glowColor, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85,
    }));
    glow.scale.set(size * 6, size * 6, 1);
    g.add(glow);
    return g;
  }

  _spawnProjectile(opts) {
    const g = opts.group;
    g.position.copy(opts.start);
    this.scene.add(g);
    const p = {
      ...opts,
      group: g,
      vel: opts.vel.clone(),
      life: opts.life ?? 2.5,
      trailT: 0,
      done: false,
    };
    this.projectiles.push(p);
  }

  _spawnMeteor(x, z, owner, opts) {
    const kind = opts.kind || 'mochi';
    const color = opts.color;
    let mesh;
    if (kind === 'star') {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: sparkTexture(color, true), transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, opacity: 1,
      }));
      s.scale.set(2.4, 2.4, 1);
      mesh = s;
    } else {
      mesh = new THREE.Group();
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.9, 14, 10), new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
      m.scale.y = 0.82;
      mesh.add(m);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff9cbd }));
      dot.position.set(0.25, 0.45, 0.6);
      mesh.add(dot);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(color), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7 }));
      glow.scale.set(3.5, 3.5, 1);
      mesh.add(glow);
    }
    mesh.position.set(x, opts.height ?? 11, z);
    this.scene.add(mesh);
    this.fx.ring(new THREE.Vector3(x, 0.05, z), color, { from: 0.5, to: 1.6, life: 0.7, opacity: 0.45 });
    this.meteors.push({
      mesh, x, z, y: opts.height ?? 11, vy: -18, owner,
      damage: opts.damage, radius: opts.radius, color, kind, done: false,
      sign: new THREE.Vector3(0, 0, 0),
    });
  }

  _updateProjectiles(dt) {
    const oppOf = (f) => this.fighters[1 - f.index];
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      const target = p.target;
      const tpos = new THREE.Vector3(target.pos.x, target.pos.y + 1.15, target.pos.z);
      if (p.homing && p.life > 0) {
        const desired = new THREE.Vector3().subVectors(tpos, p.group.position).normalize().multiplyScalar(p.speed);
        p.vel.lerp(desired, clamp(p.homing * dt, 0, 1));
        const len = p.vel.length();
        if (len > 0.001) p.vel.multiplyScalar(p.speed / len);
      }
      p.group.position.addScaledVector(p.vel, dt);
      if (p.ignite) {
        p.group.rotation.y += dt * 8;
        p.group.rotation.z += dt * 5;
      }
      p.trailT -= dt;
      if (p.trailT <= 0) {
        p.trailT = 0.035;
        this.fx.sprite(glowTexture(p.color), p.color, p.group.position, {
          scale: 0.6, from: 0.8, to: 0.1, life: 0.35, opacity: 0.6, additive: true,
        });
      }
      const dist = p.group.position.distanceTo(tpos);
      const hit = dist < (p.radius ?? 0.65) + 0.72;
      const ded = p.life <= 0 || p.group.position.y < -0.5;
      if ((hit || ded) && !p.done) {
        p.done = true;
        this.fx.explosion(p.group.position, p.color, { radius: p.source === 'frost' ? 2.6 : 1.8, count: 12, speed: 5 });
        if (p.source === 'frost') {
          this.fx.petals(p.group.position, 0xc9f4ff, 12);
          for (let k = 0; k < 5; k++) {
            const spike = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.2, 4), new THREE.MeshBasicMaterial({ color: 0xc9f4ff, transparent: true, opacity: 0.8 }));
            spike.position.copy(p.group.position).add(new THREE.Vector3(rnd(-1, 1), -0.4, rnd(-1, 1)));
            this.scene.add(spike);
            this.fx.meshes.push({
              obj: spike, life: 0.6, max: 0.6,
              update: (t) => { spike.scale.y = 1 + t * 0.8; spike.material.opacity = 0.8 * (1 - t); },
            });
          }
        }
        if (hit && !target.ko && p.life > 0) {
          const dir = new THREE.Vector3(p.vel.x, 0, p.vel.z).normalize();
          this._dealDamage(p.owner, target, p.damage, {
            dir, kb: p.source === 'frost' ? 4 : 5, up: p.source === 'frost' ? 1.5 : 2.5,
            shake: p.source === 'frost' ? 0.6 : 0.7,
            color: p.color, source: 'power', slow: p.slow, stun: p.stun,
          });
          audio.powerHit();
        }
        p.group.removeFromParent();
        p.group.traverse((o) => {
          if (o.isMesh) {
            o.geometry?.dispose?.();
            o.material?.dispose?.();
          } else if (o.isSprite) o.material?.dispose?.();
        });
        this.projectiles.splice(i, 1);
      }
    }
  }

  _updateMeteors(dt) {
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.y += m.vy * dt;
      m.mesh.position.y = m.y;
      if (m.kind === 'star') {
        m.mesh.material.rotation += dt * 8;
        if (Math.random() < 0.5) {
          this.fx.sprite(sparkTexture(m.color, true), m.color, m.mesh.position, {
            scale: 0.6, from: 1, to: 0.1, life: 0.4, opacity: 0.8,
          });
        }
      } else {
        m.mesh.rotation.y += dt * 3;
      }
      if (m.y <= 0.5) {
        const opp = this.fighters.find((f) => f !== m.owner);
        const dist = Math.hypot(opp.pos.x - m.x, opp.pos.z - m.z);
        if (m.kind === 'mochi') {
          this.fx.ring(new THREE.Vector3(m.x, 0.06, m.z), 0xffe0c2, { from: 0.4, to: 3.2, life: 0.55, opacity: 0.8 });
          this.fx.burst(new THREE.Vector3(m.x, 0.3, m.z), 0xffe0c2, { count: 12, speed: 4, size: 0.35, life: 0.6, up: 0.6 });
          this.fx.petals(new THREE.Vector3(m.x, 0.4, m.z), 0xffd9bd, 6);
        } else {
          this.fx.explosion(new THREE.Vector3(m.x, 0.4, m.z), m.color, { radius: 2.2, count: 10, speed: 4 });
        }
        audio.hit(false);
        this.ui.shake(0.25);
        if (dist < m.radius && !opp.ko) {
          const dir = new THREE.Vector3(opp.pos.x - m.x, 0, opp.pos.z - m.z).normalize();
          this._dealDamage(m.owner, opp, m.damage, {
            dir, kb: 2.2, up: m.kind === 'mochi' ? 3.5 : 2, shake: 0.3,
            color: m.color, source: 'power',
          });
        }
        m.mesh.removeFromParent();
        m.mesh.traverse?.((o) => {
          if (o.isMesh) {
            o.geometry?.dispose?.();
            o.material?.dispose?.();
          } else if (o.isSprite) o.material?.dispose?.();
        });
        this.meteors.splice(i, 1);
      }
    }
  }

  _dealDamage(attacker, target, amount, opts = {}) {
    if (target.invuln > 0 || target.ko || this.state !== 'fight') return;
    let dmg = amount;
    if (attacker.control === 'cpu') dmg *= DIFFICULTY[this.difficulty]?.damage ?? 1;
    target.hp = Math.max(0, target.hp - dmg);
    target.invuln = 0.14;
    target.hurt = Math.max(target.hurt, opts.heavy ? 0.5 : 0.32);
    if (opts.stun) target.stun = Math.max(target.stun, opts.stun);
    if (opts.slow) target.slow = Math.max(target.slow, opts.slow);
    target.energy = Math.min(100, target.energy + 7);
    attacker.energy = Math.min(100, attacker.energy + 10);
    attacker.stats.damage += dmg;
    attacker.stats.hits++;
    // combo
    if (attacker.comboHitTimer > 0) attacker.comboDealt++;
    else attacker.comboDealt = 1;
    attacker.comboHitTimer = 0.85;
    attacker.stats.maxCombo = Math.max(attacker.stats.maxCombo, attacker.comboDealt);
    const kb = opts.kb ?? 3;
    const up = opts.up ?? 1;
    const dir = opts.dir?.clone() || new THREE.Vector3(target.pos.x - attacker.pos.x, 0, target.pos.z - attacker.pos.z).normalize();
    if (!Number.isFinite(dir.x)) dir.set(0, 0, 1);
    target.vel.x += dir.x * kb;
    target.vel.z += dir.z * kb;
    target.vel.y = Math.max(target.vel.y, up);
    if (up > 1.1) {
      target.grounded = false;
      target.jumpCount = 2;
    }
    const at = target.pos.clone().add(new THREE.Vector3(0, 1.35, 0));
    this.fx.impact(at, opts.color ?? 0xfff0c0, {
      heavy: !!opts.heavy || opts.source === 'power',
      dir,
    });
    const dmgText = Math.round(dmg);
    this.ui.floater(at, String(dmgText), opts.source === 'power' ? 'power' : 'dmg');
    this.ui.shake(opts.shake ?? 0.35);
    this.hitstop = Math.max(this.hitstop, opts.heavy ? 0.075 : 0.045);
    target.toon.playHurt();
    audio.hit(!!opts.heavy);
    if (attacker.comboDealt >= 2) this.ui.combo(attacker.index, attacker.comboDealt);
    if (target.hp <= 0) {
      target.pendingKO = true;
      target.ko = true;
    }
  }

  _endRound(winner, loser, reason) {
    if (this.state !== 'fight') return;
    this.state = 'ko';
    this.koT = 0;
    this.timeScale = 0.4;
    this.roundWinner = winner;
    winner.wins++;
    this.ui.setWins(this.fighters);
    if (reason === 'ko') {
      loser.toon.playKO();
      loser.vel.set(0, 0, 0);
      loser.pendingKO = false;
      loser.invuln = 99;
      loser.toon.baseMood = 'ko';
      this.ui.announce('K.O.!', '', 2.1, 'ko');
      audio.ko();
      this.fx.burst(loser.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xffe08a, {
        count: 24, speed: 6, size: 0.6, life: 0.9, up: 1.5,
      });
      this.ui.say(winner.index, choose(['Gotcha!', 'Yatta!', 'Nice~', 'Hehe.']));
      this._schedule(0.9, () => {
        if (winner.toon) winner.toon.playVictory();
      });
    } else {
      this.ui.announce('TIME UP!', '', 2, 'ko');
      audio.victory();
      winner.toon.playVictory();
    }
  }

  _timeUp() {
    if (this.state !== 'fight') return;
    const [a, b] = this.fighters;
    if (Math.abs(a.hp - b.hp) < 1) {
      this.state = 'roundBreak';
      this.koT = 0;
      this.ui.announce('DRAW!', 'NO POINT', 1.8, 'round');
      this.ui.say(a.index, choose(['Huh?! A tie!', 'Again!', 'Eh?']));
      return;
    }
    const winner = a.hp > b.hp ? a : b;
    const loser = winner === a ? b : a;
    this._endRound(winner, loser, 'time');
  }

  _separateFighters(dt) {
    const [a, b] = this.fighters;
    if (!a || !b || a.ko || b.ko) return;
    const dx = b.pos.x - a.pos.x;
    const dz = b.pos.z - a.pos.z;
    const dist = Math.hypot(dx, dz);
    const min = 1.55;
    if (dist < min && dist > 0.0001) {
      const push = (min - dist) * 0.5;
      const nx = dx / dist;
      const nz = dz / dist;
      a.pos.x -= nx * push;
      a.pos.z -= nz * push;
      b.pos.x += nx * push;
      b.pos.z += nz * push;
    }
  }

  _worldInteractions(f, dt) {
    if (f.ko) return;
    // orbs
    for (const o of this.world.orbs) {
      if (!o.active) continue;
      const dx = o.x - f.pos.x;
      const dz = o.z - f.pos.z;
      if (dx * dx + dz * dz < 2.4 && Math.abs(f.pos.y + 1.1 - o.group.position.y) < 2.1) {
        o.active = false;
        o.respawn = o.kind === 'heal' ? 18 : 14;
        o.group.visible = false;
        f.stats.orbs++;
        this.ui.floater(o.group.position.clone(), o.kind === 'heal' ? '+HP' : '+SP', o.kind === 'heal' ? 'heal' : 'orb');
        if (o.kind === 'heal') {
          f.hp = Math.min(f.maxHp, f.hp + 14);
          audio.heal();
          this.fx.petals(o.group.position.clone(), 0xffc4dc, 10);
          this.fx.ring(o.group.position.clone(), 0xff8fb5, { from: 0.2, to: 2, vertical: true, life: 0.5 });
        } else {
          f.energy = Math.min(100, f.energy + 32);
          f.boost = 3.6;
          audio.orb();
          this.fx.burst(o.group.position.clone(), 0xffd45c, { count: 16, speed: 4, size: 0.4, life: 0.6, up: 1 });
          this.fx.ring(o.group.position.clone(), 0xffd45c, { from: 0.2, to: 2.2, vertical: true, life: 0.5 });
        }
        this.ui.say(f.index, choose(['Nice!', 'Shiny!', 'Mine!', 'Boing!']));
      }
    }
    // jump pads
    for (const p of this.world.pads) {
      if (p.cool > 0) continue;
      const dx = p.pos.x - f.pos.x;
      const dz = p.pos.z - f.pos.z;
      if (dx * dx + dz * dz < 2.0 && f.pos.y < 0.7 && f.grounded) {
        f.vel.y = 15.5;
        f.grounded = false;
        f.jumpCount = 0;
        f.toon.flipT = 0.7;
        f.toon.setMood('excited', 0.8);
        p.cool = 1.7;
        audio.pad();
        this.ui.shake(0.18);
        this.fx.ring(p.pos.clone().add(new THREE.Vector3(0, 0.15, 0)), 0x6ff2dc, { from: 0.5, to: 3.2, life: 0.55, opacity: 0.9 });
        this.fx.burst(p.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), 0x9ffff0, { count: 18, speed: 5, size: 0.4, life: 0.6, up: 1 });
        this.fx.petals(p.pos.clone().add(new THREE.Vector3(0, 0.6, 0)), 0xbff8f0, 8);
      }
    }
    // hazard: water slows and splashes, lava also burns
    const hazardAt = this.world.hazardAt || isWater;
    const inHazard = hazardAt(f.pos.x, f.pos.z);
    const lava = inHazard && this.world.hazardKind === 'lava';
    f.water = inHazard;
    if (inHazard) {
      f.waterCd -= dt;
      if (f.waterCd <= 0) {
        f.waterCd = lava ? 0.46 : 0.22;
        const speed = Math.hypot(f.vel.x, f.vel.z);
        if (lava) {
          this.fx.burst(new THREE.Vector3(f.pos.x, 0.16, f.pos.z), 0xff8a3c, {
            count: 5, speed: 2.6, size: 0.26, life: 0.5, up: 1.4, gravity: 3,
          });
          this.fx.sprite(glowTexture(0xff7a35), 0xff7a35, new THREE.Vector3(f.pos.x, 0.5, f.pos.z), {
            scale: 1.4, from: 0.8, to: 2.2, life: 0.45, opacity: 0.35,
          });
          if (speed > 0.8) audio.splash();
          if (this.state === 'fight' && !f.ko) {
            f.hp = Math.max(0, f.hp - 3);
            this.ui.floater(f.pos.clone().add(new THREE.Vector3(0, 2.3, 0)), '-3', 'dmg');
            this.ui.flash('#ff7a35', 0.07);
            if (f.hp <= 0) {
              f.ko = true;
              f.pendingKO = true;
            }
          }
        } else if (speed > 1) {
          this.fx.burst(new THREE.Vector3(f.pos.x, 0.1, f.pos.z), 0xd8f6ff, { count: 4, speed: 2, size: 0.22, life: 0.4, up: 1.2 });
          audio.splash();
        }
      }
    }
    // boundary
    const r = Math.hypot(f.pos.x, f.pos.z);
    if (r > ARENA_RADIUS) {
      const nx = f.pos.x / r;
      const nz = f.pos.z / r;
      f.pos.x = nx * ARENA_RADIUS;
      f.pos.z = nz * ARENA_RADIUS;
      const dot = f.vel.x * nx + f.vel.z * nz;
      if (dot > 0) {
        f.vel.x -= nx * dot * 1.4;
        f.vel.z -= nz * dot * 1.4;
      }
    }
  }

  _moveFighter(f, dt, inp, locked) {
    const water = (this.world.hazardAt || isWater)(f.pos.x, f.pos.z);
    const lava = water && this.world.hazardKind === 'lava';
    f.water = water;
    const speedBase = 6.1 * (f.boost > 0 ? 1.45 : 1) * (f.slow > 0 ? 0.55 : 1) * (water ? (lava ? 0.78 : 0.62) : 1);
    let mx = locked ? 0 : inp.mx;
    let mz = locked ? 0 : inp.mz;
    const mlen = Math.hypot(mx, mz);
    if (mlen > 1) {
      mx /= mlen;
      mz /= mlen;
    }
    let tvx = mx * speedBase;
    let tvz = mz * speedBase;
    if (f.hurt > 0 || f.stun > 0) {
      tvx = 0;
      tvz = 0;
    }
    const accel = f.dashT > 0 ? 3 : 12;
    f.vel.x = damp(f.vel.x, tvx, accel, dt);
    f.vel.z = damp(f.vel.z, tvz, accel, dt);
    // gravity
    f.vel.y -= 24 * dt;
    f.pos.x += f.vel.x * dt;
    f.pos.y += f.vel.y * dt;
    f.pos.z += f.vel.z * dt;
    // ground
    const groundY = water ? -0.17 : surfaceHeight(f.pos.x, f.pos.z);
    if (f.pos.y <= groundY) {
      const wasFalling = f.vel.y < -3;
      if (wasFalling && f.grounded === false) {
        this.fx.burst(new THREE.Vector3(f.pos.x, groundY + 0.05, f.pos.z), 0xfff4d8, {
          count: 6, speed: 2, size: 0.25, life: 0.35, up: 0.6,
        });
        if (f.vel.y < -9) audio.land();
      }
      f.pos.y = groundY;
      f.vel.y = 0;
      if (!f.grounded && wasFalling) {
        f.toon.setMood('surprised', 0.12);
      }
      f.grounded = true;
      f.coyote = 0.12;
      f.jumpCount = 0;
    } else {
      f.grounded = false;
      f.coyote = Math.max(0, f.coyote - dt);
    }
    // dash trail
    if (f.dashT > 0) {
      f.ghostT -= dt;
      if (f.ghostT <= 0) {
        f.ghostT = 0.06;
        this.fx.ghost(f.toon, f.power.color);
      }
    }
    f.toon.motion.speed = clamp(Math.hypot(f.vel.x, f.vel.z) / 6.2, 0, 1.5);
    f.toon.motion.grounded = f.grounded;
    f.toon.motion.vy = f.vel.y;
    f.toon.motion.dash = f.dashT;
    f.toon.motion.water = water;
    f.toon.motion.boost = f.boost;
    // passive expression
    if (f.hurt <= 0 && f.castTimer <= 0 && !f.ko) {
      if (f.hp < 25) f.toon.setBaseMood('determined');
      else f.toon.setBaseMood('neutral');
    }
  }
}
