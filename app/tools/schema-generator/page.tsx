'use client'

import { useState } from 'react'
import { Check, Copy, ExternalLink, Plus, Sparkles, Trash2 } from 'lucide-react'

type SchemaType = 'Organization' | 'LocalBusiness' | 'Product' | 'FAQPage' | 'Article' | 'BreadcrumbList'

export default function SchemaGeneratorPage() {
  const [schemaType, setSchemaType] = useState<SchemaType>('Organization')
  const [copied, setCopied] = useState(false)

  // Organization
  const [org, setOrg] = useState({
    name: 'Acme Growth Inc.',
    url: 'https://example.com',
    logo: 'https://example.com/logo.png',
    sameAs: 'https://twitter.com/acme, https://linkedin.com/company/acme',
  })

  // LocalBusiness
  const [local, setLocal] = useState({
    name: 'Downtown Dental Care',
    image: 'https://example.com/clinic.jpg',
    telephone: '+1-555-0199',
    streetAddress: '123 Market Street, Suite 400',
    addressLocality: 'San Francisco',
    addressRegion: 'CA',
    postalCode: '94105',
    addressCountry: 'US',
    priceRange: '$$',
  })

  // Product
  const [product, setProduct] = useState({
    name: 'Wireless Noise-Canceling Headphones',
    image: 'https://example.com/headphones.jpg',
    description: 'High-fidelity audio with active noise cancellation.',
    sku: 'WH-1000XM5',
    brand: 'AudioTech',
    price: '299.99',
    currency: 'USD',
  })

  // FAQ
  const [faqs, setFaqs] = useState([
    { question: 'How quickly will I see SEO results?', answer: 'Technical fixes often improve indexation in 1-2 weeks; organic rankings typically build over 2 to 6 months.' },
    { question: 'What is GEO (Generative Engine Optimization)?', answer: 'GEO optimizes your content, structured data, and citations so AI search engines like ChatGPT, Gemini, and Perplexity quote and recommend your brand.' },
  ])

  // Article
  const [article, setArticle] = useState({
    headline: 'The 2026 Guide to AI Search & GEO Optimization',
    description: 'How to structure content and entity signals to get cited by ChatGPT, Perplexity, and Google AI Overviews.',
    author: 'Sarah Jenkins',
    publisher: 'Rank Riot',
    publisherLogo: 'https://example.com/logo.png',
    datePublished: '2026-03-15',
    url: 'https://example.com/blog/geo-optimization-guide',
  })

  // Breadcrumbs
  const [crumbs, setCrumbs] = useState([
    { name: 'Home', url: 'https://example.com' },
    { name: 'Platform', url: 'https://example.com/platform' },
    { name: 'GEO Scanner', url: 'https://example.com/platform/geo' },
  ])

  function getGeneratedJson(): object {
    if (schemaType === 'Organization') {
      return {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: org.name,
        url: org.url,
        logo: org.logo,
        sameAs: org.sameAs.split(',').map((s) => s.trim()).filter(Boolean),
      }
    }

    if (schemaType === 'LocalBusiness') {
      return {
        '@context': 'https://schema.org',
        '@type': 'LocalBusiness',
        name: local.name,
        image: local.image,
        telephone: local.telephone,
        priceRange: local.priceRange,
        address: {
          '@type': 'PostalAddress',
          streetAddress: local.streetAddress,
          addressLocality: local.addressLocality,
          addressRegion: local.addressRegion,
          postalCode: local.postalCode,
          addressCountry: local.addressCountry,
        },
      }
    }

    if (schemaType === 'Product') {
      return {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.name,
        image: product.image,
        description: product.description,
        sku: product.sku,
        brand: {
          '@type': 'Brand',
          name: product.brand,
        },
        offers: {
          '@type': 'Offer',
          url: 'https://example.com',
          priceCurrency: product.currency,
          price: product.price,
          availability: 'https://schema.org/InStock',
        },
      }
    }

    if (schemaType === 'FAQPage') {
      return {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faqs.map((f) => ({
          '@type': 'Question',
          name: f.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: f.answer,
          },
        })),
      }
    }

    if (schemaType === 'Article') {
      return {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: article.headline,
        description: article.description,
        author: {
          '@type': 'Person',
          name: article.author,
        },
        publisher: {
          '@type': 'Organization',
          name: article.publisher,
          logo: {
            '@type': 'ImageObject',
            url: article.publisherLogo,
          },
        },
        datePublished: article.datePublished,
        mainEntityOfPage: {
          '@type': 'WebPage',
          '@id': article.url,
        },
      }
    }

    if (schemaType === 'BreadcrumbList') {
      return {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: crumbs.map((c, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: c.name,
          item: c.url,
        })),
      }
    }

    return {}
  }

  const jsonSnippet = JSON.stringify(getGeneratedJson(), null, 2)
  const fullHtmlSnippet = `<script type="application/ld+json">\n${jsonSnippet}\n</script>`

  function copyCode() {
    navigator.clipboard.writeText(fullHtmlSnippet)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="space-y-8">
      <div>
        <div className="inline-flex items-center gap-1.5 text-[10px] font-black tracking-widest text-[#76786f] uppercase">
          Free Utility · PDF Phase 1
        </div>
        <h1 className="text-[34px] sm:text-[44px] font-black tracking-tight leading-none mt-2">
          JSON-LD Schema Generator & Validator
        </h1>
        <p className="text-[14px] text-[#55574f] mt-3 max-w-[700px] leading-relaxed">
          Build compliant Schema.org structured data for Google Rich Results and AI citation engines. Validates syntax in real time.
        </p>
      </div>

      {/* Schema selector pills */}
      <div className="flex flex-wrap gap-2">
        {(['Organization', 'LocalBusiness', 'Product', 'FAQPage', 'Article', 'BreadcrumbList'] as SchemaType[]).map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => setSchemaType(type)}
            className={`px-3.5 py-2 rounded text-[12px] font-bold transition-all ${
              schemaType === type
                ? 'bg-[#171816] text-[#c8ff36] shadow-sm'
                : 'bg-white border border-[#deddd5] text-[#55574f] hover:bg-[#f4f2ec]'
            }`}
          >
            {type}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Form */}
        <div className="lg:col-span-6 bg-[#fffefa] border border-[#deddd5] rounded-lg p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#deddd5]">
            <h2 className="text-[15px] font-black tracking-tight">{schemaType} Properties</h2>
            <span className="text-[10px] font-extrabold uppercase text-[#83ab21] bg-[#eef6d7] px-2 py-0.5 rounded">
              schema.org/{schemaType}
            </span>
          </div>

          {schemaType === 'Organization' && (
            <div className="space-y-3 text-[12px]">
              <div>
                <label className="font-bold text-[#76786f] block mb-1">Organization Name</label>
                <input
                  type="text"
                  value={org.name}
                  onChange={(e) => setOrg({ ...org, name: e.target.value })}
                  className="w-full h-[36px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                />
              </div>
              <div>
                <label className="font-bold text-[#76786f] block mb-1">Website URL</label>
                <input
                  type="url"
                  value={org.url}
                  onChange={(e) => setOrg({ ...org, url: e.target.value })}
                  className="w-full h-[36px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                />
              </div>
              <div>
                <label className="font-bold text-[#76786f] block mb-1">Logo URL</label>
                <input
                  type="url"
                  value={org.logo}
                  onChange={(e) => setOrg({ ...org, logo: e.target.value })}
                  className="w-full h-[36px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                />
              </div>
              <div>
                <label className="font-bold text-[#76786f] block mb-1">Social Profiles (sameAs, comma separated)</label>
                <input
                  type="text"
                  value={org.sameAs}
                  onChange={(e) => setOrg({ ...org, sameAs: e.target.value })}
                  className="w-full h-[36px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                />
              </div>
            </div>
          )}

          {schemaType === 'LocalBusiness' && (
            <div className="space-y-3 text-[12px]">
              <div>
                <label className="font-bold text-[#76786f] block mb-1">Business Name</label>
                <input
                  type="text"
                  value={local.name}
                  onChange={(e) => setLocal({ ...local, name: e.target.value })}
                  className="w-full h-[36px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-[#76786f] block mb-1">Phone</label>
                  <input
                    type="text"
                    value={local.telephone}
                    onChange={(e) => setLocal({ ...local, telephone: e.target.value })}
                    className="w-full h-[36px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#76786f] block mb-1">Price Range</label>
                  <input
                    type="text"
                    value={local.priceRange}
                    onChange={(e) => setLocal({ ...local, priceRange: e.target.value })}
                    className="w-full h-[36px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-[#76786f] block mb-1">Street Address</label>
                <input
                  type="text"
                  value={local.streetAddress}
                  onChange={(e) => setLocal({ ...local, streetAddress: e.target.value })}
                  className="w-full h-[36px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold text-[#76786f] block mb-1">City</label>
                  <input
                    type="text"
                    value={local.addressLocality}
                    onChange={(e) => setLocal({ ...local, addressLocality: e.target.value })}
                    className="w-full h-[36px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#76786f] block mb-1">State</label>
                  <input
                    type="text"
                    value={local.addressRegion}
                    onChange={(e) => setLocal({ ...local, addressRegion: e.target.value })}
                    className="w-full h-[36px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#76786f] block mb-1">Zip</label>
                  <input
                    type="text"
                    value={local.postalCode}
                    onChange={(e) => setLocal({ ...local, postalCode: e.target.value })}
                    className="w-full h-[36px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {schemaType === 'Product' && (
            <div className="space-y-3 text-[12px]">
              <div>
                <label className="font-bold text-[#76786f] block mb-1">Product Name</label>
                <input
                  type="text"
                  value={product.name}
                  onChange={(e) => setProduct({ ...product, name: e.target.value })}
                  className="w-full h-[36px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                />
              </div>
              <div>
                <label className="font-bold text-[#76786f] block mb-1">Description</label>
                <textarea
                  rows={2}
                  value={product.description}
                  onChange={(e) => setProduct({ ...product, description: e.target.value })}
                  className="w-full p-2.5 rounded border border-[#deddd5] bg-white outline-none text-[12px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-[#76786f] block mb-1">Brand</label>
                  <input
                    type="text"
                    value={product.brand}
                    onChange={(e) => setProduct({ ...product, brand: e.target.value })}
                    className="w-full h-[36px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#76786f] block mb-1">SKU</label>
                  <input
                    type="text"
                    value={product.sku}
                    onChange={(e) => setProduct({ ...product, sku: e.target.value })}
                    className="w-full h-[36px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-[#76786f] block mb-1">Price</label>
                  <input
                    type="number"
                    step="0.01"
                    value={product.price}
                    onChange={(e) => setProduct({ ...product, price: e.target.value })}
                    className="w-full h-[36px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#76786f] block mb-1">Currency</label>
                  <input
                    type="text"
                    value={product.currency}
                    onChange={(e) => setProduct({ ...product, currency: e.target.value })}
                    className="w-full h-[36px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {schemaType === 'FAQPage' && (
            <div className="space-y-4">
              {faqs.map((faq, i) => (
                <div key={i} className="p-3 bg-[#f8f7f1] border border-[#deddd5] rounded space-y-2 text-[12px]">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-[#171816]">Q&A #{i + 1}</span>
                    {faqs.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setFaqs(faqs.filter((_, idx) => idx !== i))}
                        className="text-[#991b1b] hover:opacity-75"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    placeholder="Question..."
                    value={faq.question}
                    onChange={(e) => {
                      const updated = [...faqs]
                      updated[i].question = e.target.value
                      setFaqs(updated)
                    }}
                    className="w-full h-[34px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                  />
                  <textarea
                    rows={2}
                    placeholder="Answer..."
                    value={faq.answer}
                    onChange={(e) => {
                      const updated = [...faqs]
                      updated[i].answer = e.target.value
                      setFaqs(updated)
                    }}
                    className="w-full p-2.5 rounded border border-[#deddd5] bg-white outline-none text-[12px]"
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={() => setFaqs([...faqs, { question: '', answer: '' }])}
                className="w-full py-2 bg-white border border-[#deddd5] rounded text-[11px] font-bold text-[#55574f] hover:bg-[#f4f2ec] inline-flex items-center justify-center gap-1.5"
              >
                <Plus size={13} /> Add Question & Answer
              </button>
            </div>
          )}

          {schemaType === 'Article' && (
            <div className="space-y-3 text-[12px]">
              <div>
                <label className="font-bold text-[#76786f] block mb-1">Headline</label>
                <input
                  type="text"
                  value={article.headline}
                  onChange={(e) => setArticle({ ...article, headline: e.target.value })}
                  className="w-full h-[36px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                />
              </div>
              <div>
                <label className="font-bold text-[#76786f] block mb-1">Description</label>
                <textarea
                  rows={2}
                  value={article.description}
                  onChange={(e) => setArticle({ ...article, description: e.target.value })}
                  className="w-full p-2.5 rounded border border-[#deddd5] bg-white outline-none text-[12px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-[#76786f] block mb-1">Author</label>
                  <input
                    type="text"
                    value={article.author}
                    onChange={(e) => setArticle({ ...article, author: e.target.value })}
                    className="w-full h-[36px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#76786f] block mb-1">Date Published</label>
                  <input
                    type="date"
                    value={article.datePublished}
                    onChange={(e) => setArticle({ ...article, datePublished: e.target.value })}
                    className="w-full h-[36px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {schemaType === 'BreadcrumbList' && (
            <div className="space-y-3">
              {crumbs.map((crumb, i) => (
                <div key={i} className="flex gap-2 text-[12px]">
                  <input
                    type="text"
                    placeholder="Page Name"
                    value={crumb.name}
                    onChange={(e) => {
                      const updated = [...crumbs]
                      updated[i].name = e.target.value
                      setCrumbs(updated)
                    }}
                    className="flex-1 h-[34px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                  />
                  <input
                    type="url"
                    placeholder="URL"
                    value={crumb.url}
                    onChange={(e) => {
                      const updated = [...crumbs]
                      updated[i].url = e.target.value
                      setCrumbs(updated)
                    }}
                    className="flex-1 h-[34px] px-3 rounded border border-[#deddd5] bg-white outline-none"
                  />
                  {crumbs.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setCrumbs(crumbs.filter((_, idx) => idx !== i))}
                      className="px-2 text-[#991b1b]"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() => setCrumbs([...crumbs, { name: '', url: 'https://example.com' }])}
                className="w-full py-2 bg-white border border-[#deddd5] rounded text-[11px] font-bold text-[#55574f] hover:bg-[#f4f2ec] inline-flex items-center justify-center gap-1.5"
              >
                <Plus size={13} /> Add Breadcrumb Level
              </button>
            </div>
          )}
        </div>

        {/* Right Output */}
        <div className="lg:col-span-6 space-y-4">
          <div className="bg-[#fffefa] border border-[#deddd5] rounded-lg p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-black tracking-tight">Generated JSON-LD</h2>
              <div className="flex items-center gap-2">
                <a
                  href="https://search.google.com/test/rich-results"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#66831b] hover:underline"
                >
                  <span>Google Test</span>
                  <ExternalLink size={11} />
                </a>
                <button
                  type="button"
                  onClick={copyCode}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#171816] text-[#c8ff36] rounded text-[11px] font-bold hover:bg-[#34352f] transition-all"
                >
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copied ? 'Copied HTML!' : 'Copy Script Tag'}</span>
                </button>
              </div>
            </div>

            <pre className="p-4 rounded bg-[#171816] text-[#c8ff36] font-mono text-[11px] leading-relaxed overflow-x-auto max-h-[460px]">
              {fullHtmlSnippet}
            </pre>

            <div className="p-3 bg-[#f4f2ec] rounded text-[11px] text-[#55574f] space-y-1">
              <div className="font-bold text-[#171816]">Where to paste this code:</div>
              <div>
                Add this block inside the <code className="bg-white px-1 py-0.5 rounded border border-[#deddd5] text-[#171816]">&lt;head&gt;</code> tag of your page or right before <code className="bg-white px-1 py-0.5 rounded border border-[#deddd5] text-[#171816]">&lt;/body&gt;</code>.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
