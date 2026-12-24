/**
 * Snapshots of the replay taken at regular intervals, so that seeking does not
 * need to run the game again from the first frame.
 */
'use strict';

/** @typedef {import('./pikavolley_replay.js').PikachuVolleyballReplay} PikachuVolleyballReplay */

/**
 * Sprites whose position, size, visibility or animation frame changes
 * @param {PikachuVolleyballReplay['view']} view
 */
function mutableSprites({ intro, menu, game, fadeInOut }) {
  return [
    intro.container,
    intro.mark,
    menu.container,
    ...menu.container.children,
    game.container,
    game.player1,
    game.player2,
    game.ball,
    game.punch,
    game.ballHyper,
    game.ballTrail,
    ...Object.values(game.shadows),
    ...Object.values(game.messages),
    ...game.cloudContainer.children,
    ...game.waveContainer.children,
    ...game.scoreBoards[0].children,
    ...game.scoreBoards[1].children,
    fadeInOut.black,
  ];
}

function captureSprites(sprites) {
  const values = new Float64Array(sprites.length * 7);
  let i = 0;
  for (const sprite of sprites) {
    values[i++] = sprite.x;
    values[i++] = sprite.y;
    values[i++] = sprite.scale.x;
    values[i++] = sprite.scale.y;
    values[i++] = sprite.alpha;
    values[i++] = Number(sprite.visible);
    values[i++] = sprite.currentFrame ?? -1;
  }
  return values;
}

function restoreSprites(sprites, values) {
  let i = 0;
  for (const sprite of sprites) {
    sprite.position.set(values[i++], values[i++]);
    sprite.scale.set(values[i++], values[i++]);
    sprite.alpha = values[i++];
    sprite.visible = Boolean(values[i++]);
    const frame = values[i++];
    if (frame >= 0) sprite.gotoAndStop(frame);
  }
}

function captureBody(body) {
  const fields = { sound: { ...body.sound } };
  for (const key of Object.keys(body)) {
    const value = body[key];
    if (typeof value === 'number' || typeof value === 'boolean') {
      fields[key] = value;
    }
  }
  return fields;
}

/**
 * Class representing the checkpoints of a replay
 */
export class ReplayCheckpoints {
  /**
   * @param {PikachuVolleyballReplay} replay replay at its first frame
   */
  constructor(replay) {
    // At most about 256 checkpoints, however long the replay is
    this.interval = Math.max(120, Math.ceil(replay.inputs.length / 256));
    this.sprites = mutableSprites(replay.view);
    this.entries = [];
    this.record(replay);
  }

  /**
   * Take a snapshot if the replay reaches the next checkpoint
   * @param {PikachuVolleyballReplay} replay
   */
  record(replay) {
    const frame = replay.replayFrameCounter;
    if (frame !== this.entries.length * this.interval) return;

    const { menu, game } = replay.view;
    const { player1, player2, ball } = replay.physics;
    this.entries.push({
      controller: {
        state: replay.state,
        timeCurrent: replay.timeCurrent,
        timeBGM: replay.timeBGM,
        isBGMPlaying: replay.isBGMPlaying,
        replayFrameCounter: frame,
        chatCounter: replay.chatCounter,
        optionsCounter: replay.optionsCounter,
        normalFPS: replay.normalFPS,
        winningScore: replay.winningScore,
        frameCounter: replay.frameCounter,
        noInputFrameCounter: replay.noInputFrameCounter,
        slowMotionFramesLeft: replay.slowMotionFramesLeft,
        slowMotionNumOfSkippedFrames: replay.slowMotionNumOfSkippedFrames,
        selectedWithWho: replay.selectedWithWho,
        isRoomCreatorPlayer2: replay.isRoomCreatorPlayer2,
        isPlayer2Serve: replay.isPlayer2Serve,
        roundEnded: replay.roundEnded,
        gameEnded: replay.gameEnded,
      },
      bgmPlaying: replay.audio.sounds.bgm.center.isPlaying,
      scores: replay.scores.slice(),
      keyboards: replay.keyboardArray.map((keyboard) => ({ ...keyboard })),
      player1: captureBody(player1),
      player2: captureBody(player2),
      ball: captureBody(ball),
      rng: replay.gameRng.state(),
      clouds: game.cloudArray.map((cloud) => ({ ...cloud })),
      wave: { ...game.wave, yCoords: game.wave.yCoords.slice() },
      menu: {
        sittingPikachuTilesDisplacement: menu.sittingPikachuTilesDisplacement,
        selectedWithWho: menu.selectedWithWho,
        selectedWithWhoMessageSizeIncrement:
          menu.selectedWithWhoMessageSizeIncrement,
      },
      sprites: captureSprites(this.sprites),
    });
  }

  /**
   * Restore the last checkpoint before or at the frame
   * @param {PikachuVolleyballReplay} replay
   * @param {number} frame
   */
  restore(replay, frame) {
    const index = Math.min(
      Math.floor(frame / this.interval),
      this.entries.length - 1
    );
    const entry = this.entries[index];
    Object.assign(replay, entry.controller);
    replay.fakeAudio.sounds.bgm.center.isPlaying = entry.bgmPlaying;
    replay.scores = entry.scores.slice();
    entry.keyboards.forEach((keyboard, i) =>
      Object.assign(replay.keyboardArray[i], keyboard)
    );
    for (const name of ['player1', 'player2', 'ball']) {
      const body = entry[name];
      Object.assign(replay.physics[name], body, { sound: { ...body.sound } });
    }
    replay.setGameRng(entry.rng);
    const { game, menu } = replay.view;
    entry.clouds.forEach((cloud, i) =>
      Object.assign(game.cloudArray[i], cloud)
    );
    Object.assign(game.wave, entry.wave, {
      yCoords: entry.wave.yCoords.slice(),
    });
    Object.assign(menu, entry.menu);
    restoreSprites(this.sprites, entry.sprites);
  }
}
