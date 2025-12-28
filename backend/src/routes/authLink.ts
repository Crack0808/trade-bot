import { Router } from 'express'
import { AuthLinkGenerator } from '../services/AuthLinkGenerator.js'

export const authLinkRouter = Router()
const authLinkGenerator = new AuthLinkGenerator()

// Generate a new authorization link
authLinkRouter.post('/', async (req, res, next) => {
  try {
    const { baseUrl, expiresIn, callbackUrl, metadata } = req.body
    const link = await authLinkGenerator.generate({
      baseUrl: baseUrl || `${req.protocol}://${req.get('host')}`,
      expiresIn: expiresIn || 3600,
      callbackUrl,
      metadata,
    })
    res.status(201).json(link)
  } catch (error) {
    next(error)
  }
})

// Validate an authorization link
authLinkRouter.get('/:linkId/validate', async (req, res, next) => {
  try {
    const { linkId } = req.params
    const isValid = await authLinkGenerator.validate(linkId)
    res.json({ valid: isValid })
  } catch (error) {
    next(error)
  }
})

// Revoke an authorization link
authLinkRouter.delete('/:linkId', async (req, res, next) => {
  try {
    const { linkId } = req.params
    await authLinkGenerator.revoke(linkId)
    res.status(204).send()
  } catch (error) {
    next(error)
  }
})
