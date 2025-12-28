import { Router } from 'express'
import { SessionManager } from '../services/SessionManager.js'

export const sessionRouter = Router()
const sessionManager = new SessionManager()

// Create a new session
sessionRouter.post('/', async (req, res, next) => {
  try {
    const { linkId, walletAddress, walletType, chainId, signature, expiresIn } = req.body
    const session = await sessionManager.createSession({
      linkId,
      walletAddress,
      walletType,
      chainId,
      signature,
      expiresIn: expiresIn || 86400, // 24 hours default
    })
    res.status(201).json(session)
  } catch (error) {
    next(error)
  }
})

// Get session by ID
sessionRouter.get('/:sessionId', async (req, res, next) => {
  try {
    const { sessionId } = req.params
    const session = await sessionManager.getSession(sessionId)
    if (!session) {
      res.status(404).json({ error: 'Session not found' })
      return
    }
    res.json(session)
  } catch (error) {
    next(error)
  }
})

// Validate session
sessionRouter.get('/:sessionId/validate', async (req, res, next) => {
  try {
    const { sessionId } = req.params
    const isValid = await sessionManager.validateSession(sessionId)
    res.json({ valid: isValid })
  } catch (error) {
    next(error)
  }
})

// Invalidate session
sessionRouter.delete('/:sessionId', async (req, res, next) => {
  try {
    const { sessionId } = req.params
    await sessionManager.invalidateSession(sessionId)
    res.status(204).send()
  } catch (error) {
    next(error)
  }
})

// Generate credential for session
sessionRouter.post('/:sessionId/credential', async (req, res, next) => {
  try {
    const { sessionId } = req.params
    const session = await sessionManager.getSession(sessionId)
    if (!session) {
      res.status(404).json({ error: 'Session not found' })
      return
    }
    const credential = sessionManager.generateCredential(session)
    res.json(credential)
  } catch (error) {
    next(error)
  }
})
