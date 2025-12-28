import express from 'express'
import cors from 'cors'
import { authLinkRouter } from './routes/authLink.js'
import { sessionRouter } from './routes/session.js'
import { adminRouter } from './routes/admin.js'
import { errorHandler } from './middleware/errorHandler.js'
import tradingBotRoutes from './trading-bot/routes/index.js'

const app = express()
const PORT = process.env.PORT || 3001

// Middleware
app.use(cors())
app.use(express.json())

// Routes - Wallet Authorization
app.use('/api/auth-links', authLinkRouter)
app.use('/api/sessions', sessionRouter)

// Routes - Admin
app.use('/api/admin', adminRouter)

// Routes - Trading Bot
app.use('/api/trading-bot', tradingBotRoutes)

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
})

// Error handler
app.use(errorHandler)

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`)
})

export { app }
