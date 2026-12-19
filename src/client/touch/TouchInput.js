// Phones: turns real fingers into the TouchModel (gestures.js) and draws the controls.
// Listens on the whole window, so a drag can start in the dark side strips too, and only
// draws HTML elements that never take touches (pointer-events: none), so Phaser's menus,
// cards and shop still receive their taps. A small PAUSE button sits in the top-left corner,
// and a round ROLL button (same as Space) at the bottom centre, above the boss bar.
import { TouchModel } from './gestures.js';
import { rollButtonRect } from './rollButton.js';

export class TouchInput {
  /** @param {{ onPause: () => void, gameWidth?: number }} options - gameWidth: 480, to place the ROLL button */
  constructor({ onPause, gameWidth = 480 }) {
    this.gameWidth = gameWidth;
    this.model = new TouchModel();
    this.root = document.createElement('div');
    this.root.id = 'touch-layer';
    this.root.innerHTML = `
      <div class="touch-ring"><div class="touch-knob"></div></div>
      <div class="touch-trail"></div>
      <button class="touch-pause" type="button" aria-label="Pause"><span></span><span></span></button>
      <button class="touch-roll hidden" type="button" aria-label="Roll"><span class="touch-roll-ring"></span><span class="touch-roll-label">ROLL</span></button>`;
    document.body.appendChild(this.root);
    this.ring = this.root.querySelector('.touch-ring');
    this.knob = this.root.querySelector('.touch-knob');
    this.trail = this.root.querySelector('.touch-trail');
    this.pauseButton = this.root.querySelector('.touch-pause');
    // pointerup, not click: while Phaser's pause menu is up the browser may not turn a tap into
    // a click, and then the button could open the menu but never close it.
    this.pauseButton.addEventListener('pointerup', (e) => {
      e.preventDefault();
      onPause();
    });
    this.pauseButton.addEventListener('click', (e) => { if (e.detail === 0) onPause(); }); // keyboard (Enter)

    // ROLL: acts the moment the finger goes down (dodging needs to be instant). One press is one
    // roll; holding does not repeat (pointerdown fires once per touch). Its touches never become
    // the joystick, and the joystick finger cannot press it (only touches that START on it count).
    this.rollButton = this.root.querySelector('.touch-roll');
    this.rollButton.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.rollButton.classList.contains('hidden')) return;
      this.model.queueRoll();
      this.rollButton.classList.remove('pressed');
      void this.rollButton.offsetWidth; // restart the press animation
      this.rollButton.classList.add('pressed');
      try { navigator.vibrate?.(15); } catch { /* not supported (iPhone): no buzz, no error */ }
    });
    this.rollButton.addEventListener('click', (e) => { if (e.detail === 0) this.model.queueRoll(); }); // keyboard
    this.lastRollRect = '';

    const isFinger = (e) => e.pointerType !== 'mouse';
    const onPauseButton = (e) => e.target instanceof Element && e.target.closest('.touch-pause, .touch-roll');
    this.handlers = {
      pointerdown: (e) => {
        if (!isFinger(e) || onPauseButton(e)) return;
        this.model.setScreenWidth(window.innerWidth);
        this.model.down(e.pointerId, e.clientX, e.clientY, e.timeStamp);
        this.render();
      },
      pointermove: (e) => {
        if (!isFinger(e)) return;
        this.model.move(e.pointerId, e.clientX, e.clientY, e.timeStamp);
        if (this.model.lastSwipe) {
          this.flashTrail(this.model.lastSwipe);
          this.model.lastSwipe = null;
        }
        this.render();
      },
      pointerup: (e) => this.release(e.pointerId),
      pointercancel: (e) => this.release(e.pointerId),
    };
    for (const [type, fn] of Object.entries(this.handlers)) window.addEventListener(type, fn, { passive: true });
    // Switching apps, a call, or the tab hiding: let go of every finger so the hero stops.
    this.releaseAll = () => { this.model.releaseAll(); this.render(); };
    window.addEventListener('blur', this.releaseAll);
    this.onVisibility = () => { if (document.hidden) this.releaseAll(); };
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  release(id) {
    this.model.up(id);
    this.render();
  }

  /** Called every frame by the game scene. */
  read() {
    return this.model.read(performance.now());
  }

  /**
   * While a menu, a card choice, the shop, a cutscene or the end screen is up, touches belong
   * to it: the hero stops and no joystick appears.
   * @param {boolean} blocked
   * @param {boolean} [pauseVisible=true]
   */
  setBlocked(blocked, pauseVisible = true) {
    if (blocked !== this.model.blocked) {
      this.model.setBlocked(blocked);
      this.render();
    }
    this.pauseButton.classList.toggle('hidden', !pauseVisible);
  }

  /**
   * Every frame: show or hide the ROLL button, place it on the game picture, and fill its
   * cooldown ring (1 = just rolled, 0 = ready).
   * @param {{ visible: boolean, cooldown: number, canvas: Element | null }} s
   */
  setRollState({ visible, cooldown, canvas }) {
    this.rollButton.classList.toggle('hidden', !visible);
    if (!visible) return;
    const rect = canvas?.getBoundingClientRect();
    if (rect && rect.width > 0) {
      const r = rollButtonRect(rect, this.gameWidth);
      const key = `${Math.round(r.left)},${Math.round(r.top)},${r.size}`;
      if (key !== this.lastRollRect) {
        this.lastRollRect = key;
        Object.assign(this.rollButton.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.size}px`, height: `${r.size}px` });
      }
    }
    const left = Math.round(Math.min(1, Math.max(0, cooldown)) * 100) / 100;
    this.rollButton.style.setProperty('--cooldown', String(left));
    this.rollButton.classList.toggle('cooling', left > 0);
  }

  render() {
    const mover = this.model.mover;
    this.ring.classList.toggle('show', Boolean(mover));
    if (!mover) return;
    const { base, pos } = mover;
    this.ring.style.transform = `translate(${base.x}px, ${base.y}px)`;
    this.knob.style.transform = `translate(${pos.x - base.x}px, ${pos.y - base.y}px)`;
  }

  /** A short orange streak along the swipe, so a roll is clearly felt. */
  flashTrail(swipe) {
    const dx = swipe.endX - swipe.startX;
    const dy = swipe.endY - swipe.startY;
    const length = Math.hypot(dx, dy);
    const t = this.trail;
    t.style.width = `${length}px`;
    t.style.transform = `translate(${swipe.startX}px, ${swipe.startY}px) rotate(${Math.atan2(dy, dx)}rad)`;
    t.classList.remove('flash');
    void t.offsetWidth; // restart the animation
    t.classList.add('flash');
  }

  destroy() {
    for (const [type, fn] of Object.entries(this.handlers)) window.removeEventListener(type, fn);
    window.removeEventListener('blur', this.releaseAll);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.root.remove();
  }
}
