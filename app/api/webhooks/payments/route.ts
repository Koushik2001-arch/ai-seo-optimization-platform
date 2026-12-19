import crypto from 'node:crypto'
import { NextResponse } from 'next/server'
import Stripe from 'stripe'
import { isValidPlanTier } from '@/lib/plans'
import { setUserPlanTier } from '@/lib/user-plans'

export const runtime = 'nodejs'

function verifyRazorpaySignature(rawBody: string, signature: string, secret: string): boolean {
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex')
  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(signature, 'utf8')
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

export async function POST(request: Request) {
  const rawBody = await request.text()
  const stripeSignature = request.headers.get('stripe-signature')
  const razorpaySignature = request.headers.get('x-razorpay-signature')

  if (stripeSignature) {
    const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim()
    const apiKey = process.env.STRIPE_SECRET_KEY?.trim()
    if (!secret || !apiKey) {
      return NextResponse.json({ error: 'Stripe webhook is not configured.' }, { status: 503 })
    }

    let event: Stripe.Event
    try {
      const stripe = new Stripe(apiKey)
      event = stripe.webhooks.constructEvent(rawBody, stripeSignature, secret)
    } catch {
      return NextResponse.json({ error: 'Invalid Stripe webhook signature.' }, { status: 401 })
    }

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session
      const userId = session.metadata?.userId
      const planTier = session.metadata?.planTier
      if (session.payment_status === 'paid' && userId && isValidPlanTier(planTier) && planTier !== 'free') {
        await setUserPlanTier(userId, planTier, 'stripe')
      }
    } else if (event.type === 'customer.subscription.deleted') {
      const sub = event.data.object as Stripe.Subscription
      const userId = sub.metadata?.userId
      if (userId) {
        await setUserPlanTier(userId, 'free', 'stripe')
      }
    }

    return NextResponse.json({ received: true })
  }

  if (razorpaySignature) {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim()
    if (!secret) {
      return NextResponse.json({ error: 'Razorpay webhook is not configured.' }, { status: 503 })
    }

    if (!verifyRazorpaySignature(rawBody, razorpaySignature, secret)) {
      return NextResponse.json({ error: 'Invalid Razorpay webhook signature.' }, { status: 401 })
    }

    let payload: unknown
    try {
      payload = JSON.parse(rawBody)
    } catch {
      return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 })
    }

    const record = typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>) : {}
    const eventName = typeof record.event === 'string' ? record.event : ''
    const entity = (record.payload as Record<string, unknown> | undefined)?.payment as Record<string, unknown> | undefined
    const paymentEntity = (entity?.entity as Record<string, unknown> | undefined) ?? {}
    const notes = (paymentEntity.notes as Record<string, unknown> | undefined) ?? {}
    const userId = typeof notes.userId === 'string' ? notes.userId : ''
    const planTier = notes.planTier

    if ((eventName === 'payment.captured' || eventName === 'subscription.activated') && userId && isValidPlanTier(planTier) && planTier !== 'free') {
      await setUserPlanTier(userId, planTier, 'razorpay')
    } else if (eventName === 'subscription.cancelled' && userId) {
      await setUserPlanTier(userId, 'free', 'razorpay')
    }

    return NextResponse.json({ received: true })
  }

  return NextResponse.json({ error: 'Missing payment webhook signature.' }, { status: 401 })
}
