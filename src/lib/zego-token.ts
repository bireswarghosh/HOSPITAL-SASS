import crypto from 'node:crypto'

/**
 * Official ZEGOCLOUD Token04 server-side generator (AES-128-CBC).
 * Generates a short-lived, room-scoped authentication token without any
 * external dependency. `serverSecret` must be a 32-character UTF-8 string.
 */
export function generateZegoToken04(input: {
  appId: number
  userId: string
  serverSecret: string
  effectiveTimeInSeconds: number
  roomId?: string
}): string {
  const { appId, userId, serverSecret, effectiveTimeInSeconds, roomId } = input
  if (!Number.isInteger(appId) || appId <= 0) {
    throw new Error('Valid numeric ZEGOCLOUD App ID is required')
  }
  const secret = serverSecret.trim()
  if (secret.length !== 32) {
    throw new Error('ZEGOCLOUD Server Secret must be exactly 32 characters')
  }
  if (!userId) {
    throw new Error('userId is required to generate ZEGOCLOUD token')
  }

  const createTime = Math.floor(Date.now() / 1000)
  const expire = createTime + Math.max(60, Math.trunc(effectiveTimeInSeconds))
  const nonce = Math.floor(Math.random() * 2147483647)

  const payloadObj = roomId
    ? {
        room_id: roomId,
        privilege: { 1: 1, 2: 1 }, // loginRoom = 1, publishStream = 1
        stream_id_list: null,
      }
    : {}

  const plainText = JSON.stringify({
    app_id: appId,
    user_id: userId,
    nonce,
    ctime: createTime,
    expire,
    payload: JSON.stringify(payloadObj),
  })

  // Random 16-byte ASCII IV matching ZEGOCLOUD Token04 spec
  const ivChars = '0123456789abcdefghijklmnopqrstuvwxyz'
  let iv = ''
  for (let i = 0; i < 16; i++) {
    iv += ivChars[Math.floor(Math.random() * ivChars.length)]
  }

  const keyBuf = Buffer.from(secret, 'utf8')
  const alg =
    keyBuf.length === 16
      ? 'aes-128-cbc'
      : keyBuf.length === 24
        ? 'aes-192-cbc'
        : keyBuf.length === 32
          ? 'aes-256-cbc'
          : null
  if (!alg) {
    throw new Error('ZEGOCLOUD Server Secret must be 16, 24, or 32 bytes')
  }

  const cipher = crypto.createCipheriv(alg, keyBuf, Buffer.from(iv, 'utf8'))
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()])

  // Binary layout: int64 expire (8B) | uint16 ivLen (2B) | iv (16B) | uint16 encLen (2B) | encBytes
  const bExpire = Buffer.alloc(8)
  bExpire.writeBigInt64BE(BigInt(expire), 0)

  const bIvLen = Buffer.alloc(2)
  bIvLen.writeUInt16BE(iv.length, 0)
  const bIv = Buffer.from(iv, 'utf8')

  const bEncLen = Buffer.alloc(2)
  bEncLen.writeUInt16BE(encrypted.length, 0)

  const tokenBuf = Buffer.concat([bExpire, bIvLen, bIv, bEncLen, encrypted])
  return `04${tokenBuf.toString('base64')}`
}
