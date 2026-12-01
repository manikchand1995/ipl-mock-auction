import assert from 'node:assert/strict';
import test from 'node:test';
import { io as ioc, Socket } from '../../web/node_modules/socket.io-client';
import { IPL_2027_RETAINED_NAMES } from '../../shared/constants';
import { JoinSessionResponse, PublicRoomState } from '../../shared/types';
import { httpServer, io, roomManager } from '../index';

function emitAck<T>(socket: Socket, event: string, payload?: unknown): Promise<T> {
  return new Promise((resolve) => {
    if (payload === undefined) {
      socket.emit(event, (res: T) => resolve(res));
    } else {
      socket.emit(event, payload, (res: T) => resolve(res));
    }
  });
}

function waitForState(
  socket: Socket,
  predicate: (state: PublicRoomState) => boolean,
  timeoutMs = 4000
): Promise<PublicRoomState> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('stateUpdate', handler);
      reject(new Error('Timed out waiting for stateUpdate'));
    }, timeoutMs);
    const handler = (state: PublicRoomState) => {
      if (predicate(state)) {
        clearTimeout(timer);
        socket.off('stateUpdate', handler);
        resolve(state);
      }
    };
    socket.on('stateUpdate', handler);
  });
}

test('multi-client multiplayer lifecycle: join, team conflict, retentions, concurrent bids, chat, leave', async () => {
  await new Promise<void>((resolve) => {
    httpServer.listen(0, () => resolve());
  });
  const addr = httpServer.address();
  const port = typeof addr === 'object' && addr ? addr.port : 4000;
  const url = `http://127.0.0.1:${port}`;

  const host: Socket = ioc(url, { transports: ['websocket'], reconnection: false });
  const friend: Socket = ioc(url, { transports: ['websocket'], reconnection: false });
  let createdRoomCode: string | null = null;

  try {
    await Promise.all([
      new Promise<void>((r) => host.on('connect', () => r())),
      new Promise<void>((r) => friend.on('connect', () => r())),
    ]);

    // 1. Host creates MULTIPLAYER room with CSK
    const createRes = await emitAck<JoinSessionResponse>(host, 'createRoom', {
      displayName: 'HostManager',
      preferredTeamId: 'csk',
      config: { mode: 'MULTIPLAYER', enableRetentionAndRTM: true },
    });
    assert.equal(createRes.ok, true);
    assert.ok(createRes.roomCode);
    createdRoomCode = createRes.roomCode!;

    // 2. Friend joins the room
    const joinRes = await emitAck<JoinSessionResponse>(friend, 'joinRoom', {
      roomCode: createdRoomCode,
      displayName: 'FriendManager',
    });
    assert.equal(joinRes.ok, true);

    // 3. Friend tries CSK (should fail because Host owns CSK), then picks MI
    const conflictRes = await emitAck<{ ok: boolean }>(friend, 'selectTeam', {
      teamId: 'csk',
    });
    assert.equal(conflictRes.ok, false);

    const miStatePromise = waitForState(
      host,
      (s) => s.teams['mi'].ownerType === 'HUMAN'
    );
    const selectRes = await emitAck<{ ok: boolean }>(friend, 'selectTeam', {
      teamId: 'mi',
    });
    assert.equal(selectRes.ok, true);
    const lobbyState = await miStatePromise;
    assert.equal(lobbyState.teams['mi'].ownerName, 'FriendManager');

    // 4. Host starts auction -> enters RETENTION
    const retStatePromise = waitForState(host, (s) => s.phase === 'RETENTION');
    host.emit('startAuction');
    const retState = await retStatePromise;
    assert.equal(retState.phase, 'RETENTION');

    // 5. Host locks CSK retentions (room stays in RETENTION waiting for Friend)
    const halfLockedPromise = waitForState(
      friend,
      (s) => s.retentionReadyTeams.includes('csk')
    );
    const cskLock = await emitAck<{ ok: boolean }>(host, 'submitRetentions', {
      playerIds: [],
    });
    assert.equal(cskLock.ok, true);
    const halfLocked = await halfLockedPromise;
    assert.equal(halfLocked.phase, 'RETENTION');

    // 6. Friend locks MI retentions -> transitions to BIDDING
    const biddingPromise = waitForState(
      host,
      (s) => s.phase === 'BIDDING' && Boolean(s.currentLot)
    );
    const miLock = await emitAck<{ ok: boolean }>(friend, 'submitRetentions', {
      playerIds: [],
    });
    assert.equal(miLock.ok, true);
    const biddingState = await biddingPromise;
    assert.equal(biddingState.phase, 'BIDDING');
    assert.equal(
      biddingState.teams['rcb'].squad.length,
      IPL_2027_RETAINED_NAMES.rcb.length
    );

    // 7. Concurrent bidding: Host opens bid, self-outbid fails, Friend outbids Host
    const hostBidPromise = waitForState(
      friend,
      (s) => s.currentLot?.highestBidderTeamId === 'csk'
    );
    const bid1 = await emitAck<{ ok: boolean }>(host, 'placeBid', {});
    assert.equal(bid1.ok, true);
    await hostBidPromise;

    const selfBid = await emitAck<{ ok: boolean }>(host, 'placeBid', {});
    assert.equal(selfBid.ok, false);

    const friendBidPromise = waitForState(
      host,
      (s) => s.currentLot?.highestBidderTeamId === 'mi'
    );
    const bid2 = await emitAck<{ ok: boolean }>(friend, 'placeBid', {});
    assert.equal(bid2.ok, true);
    const afterFriendBid = await friendBidPromise;
    assert.equal(afterFriendBid.currentLot?.highestBidderTeamId, 'mi');

    // 8. Chat broadcast reaches other client
    const chatPromise = waitForState(host, (s) =>
      s.chatMessages.some((m) => m.text === 'Great bid!' && m.senderName === 'FriendManager')
    );
    friend.emit('sendChat', { text: 'Great bid!' });
    await chatPromise;

    // 9. Friend leaves room -> MI converts back to AI bot cleanly
    const aiTakeoverPromise = waitForState(
      host,
      (s) => s.teams['mi'].ownerType === 'AI'
    );
    await emitAck<{ ok: boolean }>(friend, 'leaveRoom');
    const afterLeave = await aiTakeoverPromise;
    assert.equal(afterLeave.teams['mi'].ownerType, 'AI');
  } finally {
    host.disconnect();
    friend.disconnect();
    if (createdRoomCode) {
      roomManager.getRoom(createdRoomCode)?.destroy();
    }
    io.disconnectSockets(true);
    io.close();
  }
});

test.after(() => {
  setImmediate(() => process.exit(0));
});
