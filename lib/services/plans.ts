import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import Stripe from 'stripe'
import { auth } from '@/lib/auth'
import { isValidPlanTier, USER_PLANS } from '@/lib/plans'
import { getOrCreateUserPlan, setUserPlanTier } from '@/lib/user-plans'

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Sign in to view your profile plan.' }, { status: 401 })
  }

  const plan = await getOrCreateUserPlan(session.user.id)
  return NextResponse.json({ plan, definition: USER_PLANS[plan.planTier] })
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Sign in to update your profile plan.' }, { status: 401 })
  }

  let body: { planTier?: unknown; paymentMethod?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 })
  }

  if (!isValidPlanTier(body.planTier)) {
    return NextResponse.json({ error: 'Select a valid plan: free, pro, or pro_max.' }, { status: 400 })
  }

  const targetTier = body.planTier
  const planDef = USER_PLANS[targetTier]

  if (targetTier === 'free') {
    const saved = await setUserPlanTier(session.user.id, 'free', 'local')
    return NextResponse.json({
      plan: {
        planTier: saved.planTier,
        monthlyPriceInr: saved.monthlyPriceInr,
        status: saved.status,
        paymentProvider: saved.paymentProvider,
      },
      definition: planDef,
    })
  }

  // Paid tiers (pro, pro_max) can only be activated via a verified payment webhook.
  if (
    body.paymentMethod === 'stripe' &&
    process.env.STRIPE_SECRET_KEY?.trim()
  ) {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY.trim())
    const origin = new URL(request.url).origin
    const checkout = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer_email: session.user.email,
      line_items: [
        {
          price_data: {
            currency: 'inr',
            product_data: {
              name: `Rank Riot ${planDef.name}`,
              description: planDef.tagline,
            },
            unit_amount: planDef.priceInr * 100,
            recurring: { interval: 'month' },
          },
          quantity: 1,
        },
      ],
      success_url: `${origin}/dashboard?tab=billing&upgraded=${targetTier}`,
      cancel_url: `${origin}/dashboard?tab=billing`,
      metadata: {
        userId: session.user.id,
        planTier: targetTier,
      },
    })
    return NextResponse.json({ checkoutUrl: checkout.url })
  }

  return NextResponse.json(
    { error: 'Paid plan upgrades require verified payment checkout. Configure Stripe or Razorpay to upgrade.' },
    { status: 402 }
  )
}
