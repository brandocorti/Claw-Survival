// Reads the keyboard (and, on phones, touch) into a PlayerInput each frame.
// WASD / arrows move, Space rolls, E talks to the salesman. Shooting is automatic; the mouse is left
// free for menus (level-up cards in milestone 3).
// Phones: touch/TouchInput.js (drag to walk, fast left-to-right swipe to roll) feeds the same
// object, so the rest of the game never knows whether input came from keys or a finger.

export class InputSystem {
  /**
   * @param {Phaser.Scene} scene
   * @param {{ read: () => { moveX: number, moveY: number, roll: boolean } } | null} [touch]
   */
  constructor(scene, touch = null) {
    this.keys = scene.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE');
    this.touch = touch;
    // Queued so a tap shorter than one frame is never lost.
    this.rollQueued = false;
    this.interactQueued = false;
    scene.input.keyboard.on('keydown-E', (event) => { if (!event.repeat) this.interactQueued = true; });
    scene.input.keyboard.on('keydown-SPACE', () => { this.rollQueued = true; });
  }

  /** @returns {import('../../shared/protocol.js').PlayerInput} */
  read() {
    const k = this.keys;
    let moveX = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
    let moveY = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
    let roll = this.rollQueued;
    const interact = this.interactQueued;
    this.rollQueued = false;
    this.interactQueued = false;
    if (this.touch) {
      const t = this.touch.read();
      // Keys win when held (a tablet with a keyboard); otherwise the finger moves the hero.
      if (moveX === 0 && moveY === 0) {
        moveX = t.moveX;
        moveY = t.moveY;
      }
      roll = roll || t.roll;
    }
    return { moveX, moveY, roll, interact };
  }

  /** Talk to the salesman, as the E key does (phones: a tap on him). */
  queueInteract() {
    this.interactQueued = true;
  }
}
