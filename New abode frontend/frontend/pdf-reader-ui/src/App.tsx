import React from 'react'
import axios from 'axios'
import UploadPdfButton from './components/UploadPdfButton'
import GenerateAudioButton from './components/GenerateAudioButton'
import RecommendationsSidebar, { type Recommendation } from './components/RecommendationsSidebar'
import FilePicker from './components/FilePicker'

type InsightsData = {
  summary?: string
  insights: string[]
  facts: string[]
  contradictions: string[]
  citations?: { filename?: string; page_number?: number; snippet?: string }[]
}

export default function App() {
  const [availableFiles, setAvailableFiles] = React.useState<string[]>([])
  const [currentFile, setCurrentFile] = React.useState<string | null>(null)
  const [recs, setRecs] = React.useState<Recommendation[]>([])
  const viewerApiRef = React.useRef<any>(null)
  const pendingPageRef = React.useRef<number | null>(null)
  const [adobeClientId, setAdobeClientId] = React.useState<string>('')
  const [lastSelection, setLastSelection] = React.useState<string>('')
  const [lastPage, setLastPage] = React.useState<number | null>(null)
  const [showInsights, setShowInsights] = React.useState(false)
  const [insightsData, setInsightsData] = React.useState<InsightsData | null>(null)
  const [insightsLoading, setInsightsLoading] = React.useState(false)
  const [insightsError, setInsightsError] = React.useState<string | null>(null)

  const onUploaded = (filenames: string[]) => {
    const next = Array.from(new Set([ ...availableFiles, ...filenames ]))
    setAvailableFiles(next)
    if (filenames.length > 0) setCurrentFile(filenames[0])
  }

  // Load public config (Adobe client ID) from backend once
  React.useEffect(() => {
    const api = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8001').replace(/\/$/, '')
    axios.get(`${api}/config/public`).then((res) => {
      const cid = res.data?.adobeClientId?.toString?.() || ''
      if (cid) setAdobeClientId(cid)
    }).catch(() => {
      // ignore, fallback to VITE var
    })
  }, [])

  React.useEffect(() => {
    if (!currentFile) return
    const adobeAny: any = (window as any)
    const render = () => {
  const clientId = adobeClientId || import.meta.env.VITE_ADOBE_CLIENT_ID || 'YOUR_ADOBE_CLIENT_ID'
      const view = new adobeAny.AdobeDC.View({ clientId, divId: 'adobe-dc-view' })
  const api = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8001').replace(/\/$/, '')
  const url = `${api}/document_library/${encodeURIComponent(currentFile)}`
      const previewPromise = view.previewFile({
        content: { location: { url } },
        metaData: { fileName: currentFile },
      }, {})

      // Capture viewer APIs when ready
      previewPromise.then((apis: any) => {
        viewerApiRef.current = apis
        if (pendingPageRef.current) {
          apis.gotoLocation({ pageNumber: pendingPageRef.current })
          pendingPageRef.current = null
        }
      })

  // Listen for viewer events
      view.registerCallback(
        adobeAny.AdobeDC.View.Enum.CallbackType.EVENT_LISTENER,
        async (event: any) => {
          if (!currentFile) return
          if (event?.type === 'TEXT_COPY') {
            const text = event?.data?.text || event?.data?.copiedText || event?.data?.selectedText || ''
            if (text && text.trim().length > 0) {
      setLastSelection(text)
              try {
                const res = await axios.post(`${(import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8001').replace(/\/$/, '')}/recommendations`, { text, k: 5 })
                setRecs(res.data?.results ?? [])
              } catch (e) {
                console.error('Recommendations failed', e)
              }
            }
          } else if (event?.type === 'PAGE_VIEW') {
            const page = event?.data?.pageNumber || event?.pageNumber
            if (page) {
      setLastPage(page)
              try {
                const res = await axios.post(`${(import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8001').replace(/\/$/, '')}/recommendations`, { filename: currentFile, page_number: page, k: 5 })
                setRecs(res.data?.results ?? [])
              } catch (e) {
                console.error('Recommendations failed', e)
              }
            }
          }
        },
        { enablePDFAnalytics: true }
      )
    }
    if (adobeAny && adobeAny.AdobeDC) render()
    else document.addEventListener('adobe_dc_view_sdk.ready', render, { once: true })
  }, [currentFile, adobeClientId])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', fontFamily: 'Inter, system-ui, sans-serif' }}>
      {/* Header */}
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px', borderBottom: '1px solid #faf8f8ff', background: 'linear-gradient(120deg, #9851e4ff 25%, #d50d35ff 85%)' }}>
        <h1 style={{ margin: 0, padding: '3px', fontSize: 35, fontWeight: 800, color: 'white' }}>Documents Intelligence Engine</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {currentFile && <FilePicker currentFile={currentFile} onChange={(f) => setCurrentFile(f)} />}
          {currentFile && (
            <>
              <GenerateAudioButton getContext={async () => {
                if (lastSelection && lastSelection.trim().length > 0) return { text: lastSelection }
                if (currentFile && lastPage) return { filename: currentFile, page_number: lastPage }
                if (currentFile) return { filename: currentFile, page_number: 1 }
                throw new Error('No context available')
              }} />
              <button
                onClick={async () => {
                  setInsightsError(null)
                  setInsightsData(null)
                  setInsightsLoading(true)
                  try {
                    const payload: any = {}
                    if (lastSelection && lastSelection.trim().length > 0) {
                      payload.text = lastSelection
                    } else if (currentFile && lastPage) {
                      payload.filename = currentFile
                      payload.page_number = lastPage
                    } else if (currentFile) {
                      payload.filename = currentFile
                      payload.page_number = 1
                    } else {
                      throw new Error('No context available')
                    }
                    const res = await axios.post(`${(import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8001').replace(/\/$/, '')}/insights`, { ...payload, k: 5 })
                    setInsightsData(res.data as InsightsData)
                  } catch (e: any) {
                    console.error('Insights failed', e)
                    setInsightsError(e?.response?.data?.detail || e?.message || 'Insights failed')
                  } finally {
                    setInsightsLoading(false)
                    setShowInsights(true)
                  }
                }}
                title="Get insights (from selection or current page)"
                className="header-button"
              >
                💡 Insights
              </button>
            </>
          )}
          {/*<UploadPdfButton onUploaded={onUploaded} />*/}
        </div>
      </header>

      {/* Main content area */}
      <main style={{ display: 'flex', 
        flex: 1, 
        minHeight: 0, 
        background: 'linear-gradient(120deg, #9851e4ff 25%, #d50d35ff 85%)',overflow: 'hidden'  }}>
        {!currentFile ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,perspective: '1200px' }}>
            <div style={{
               textAlign: 'center',
              background: 'rgba(255, 255, 255, 0.25)',
              backdropFilter: 'blur(12px)',
              padding: '40px 50px',
              borderRadius: '20px',
              width: 'clamp(500px, 60vw, 700px)', // Responsive width
              border: '10px solid rgba(248, 246, 246, 0.98)',
              boxShadow: '0 8px 32px 0 rgba(31, 38, 135, 0.3)',
              transform: 'rotateY(-3deg) rotateX(10deg)',
              transition: 'transform 0.5s ease',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px'
            }}>

              {/* 1. Professional Illustration */}
              <div style={{ marginBottom: '16px' }}>
                <svg width="80" height="80" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ margin: '0 auto' }}>
                  <path d="M14 2H6C5.46957 2 4.96086 2.21071 4.58579 2.58579C4.21071 2.96086 4 3.46957 4 4V20C4 20.5304 4.21071 21.0391 4.58579 21.4142C4.96086 21.7893 5.46957 22 6 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V8L14 2Z" stroke="#e6e9edff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M14 2V8H20" stroke="#e9ebefff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M16 13H8" stroke="#eff0f2ff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M16 17H8" stroke="#edeef0ff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M10 9H8" stroke="#f6f7faff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>

              <h2 style={{ marginTop: 0, fontSize: 30, fontWeight: 770 , color: '#eaecf1ff'}}>Welcome to Connecting the Dots</h2>
              <p style={{ color: '#f5f7f9ff', margin: 0 , fontSize: '20px'}}>Upload a PDF to get started</p>
              {/* Upload and Sample Section */}
              <div style={{ margin: '16px 0' }}>
                <UploadPdfButton onUploaded={onUploaded} />
                <button
                  onClick={() => alert('This would load a sample PDF!')} // Replace with logic to load a sample file
                  style={{ background: 'transparent', border: 'none', color: '#1d4ed8', cursor: 'pointer', marginTop: '12px' }}>
                </button>
              </div>
              
              {/*<UploadPdfButton onUploaded={onUploaded} />*/}
              {/* 2. Key Features Section */}
              <div style={{ display: 'flex', justifyContent: 'space-around', gap: '20px', borderTop: '1px solid rgba(255, 255, 255, 0.4)', paddingTop: '24px' }}>
                <div style={{ textAlign: 'center' }}>
                  <h4 style={{ margin: '0 0 4px 0', color: '#f3f4f8ff',fontSize: '16px' }}>💡 Instant Insights</h4>
                  <p style={{ margin: 0, fontSize: '14px', color: '#edf0f4ff' }}>Extract key facts and summaries.</p>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <h4 style={{ margin: '0 0 4px 0', color: '#f6f7f9ff' }}>🎙️ Audio Narrations</h4>
                  <p style={{ margin: 0, fontSize: '14px', color: '#e9edf4ff' }}>Listen to your documents on the go.</p>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <h4 style={{ margin: '0 0 4px 0', color: '#f4f5f7ff' }}>🔗 Smart Recommendations</h4>
                  <p style={{ margin: 0, fontSize: '14px', color: '#f1f3f5ff' }}>Discover related content.</p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* PDF Viewer Column */}
            <section style={{ flex: 1, padding: 16, minWidth: 0 }}>
              <div id="adobe-dc-view" style={{ width: '100%', height: '100%', minHeight: 400, background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8 }} />
            </section>

            {/* Recommendations Sidebar */}
            <RecommendationsSidebar
              items={recs}
              onClickItem={(item) => {
                if (item.filename && item.filename !== currentFile) {
                  pendingPageRef.current = item.page_number ?? null
                  setCurrentFile(item.filename)
                  return
                }
                if (item.page_number && viewerApiRef.current?.gotoLocation) {
                  viewerApiRef.current.gotoLocation({ pageNumber: item.page_number })
                }
              }}
            />
          </>
        )}
      </main>

      {/* Insights Modal */}
      {showInsights && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16
          }}
          onClick={() => setShowInsights(false)}
        >
          <div
            style={{ width: 'min(800px, 95vw)', maxHeight: '85vh', overflow: 'auto', background: '#fff', borderRadius: 10, border: '1px solid #e5e7eb', padding: 16 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>Insights</h2>
              <button onClick={() => setShowInsights(false)} style={{ background: 'transparent', border: 'none', fontSize: 18, cursor: 'pointer' }}>✖</button>
            </div>

            {insightsLoading && <div>Analyzing…</div>}
            {insightsError && <div style={{ color: '#b91c1c' }}>Error: {insightsError}</div>}

            {insightsData && (
              <div style={{ display: 'grid', gap: 12 }}>
                {insightsData.summary && (
                  <section>
                    <h3 style={{ margin: '8px 0' }}>Summary</h3>
                    <p style={{ margin: 0 }}>{insightsData.summary}</p>
                  </section>
                )}
                <section>
                  <h3 style={{ margin: '8px 0' }}>Key insights</h3>
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {insightsData.insights?.map((s, i) => <li key={`ins-${i}`}>{s}</li>)}
                  </ul>
                </section>
                <section>
                  <h3 style={{ margin: '8px 0' }}>Facts</h3>
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {insightsData.facts?.map((s, i) => <li key={`fact-${i}`}>{s}</li>)}
                  </ul>
                </section>
                <section>
                  <h3 style={{ margin: '8px 0' }}>Contradictions</h3>
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {insightsData.contradictions?.map((s, i) => <li key={`con-${i}`}>{s}</li>)}
                  </ul>
                </section>
                {insightsData.citations && insightsData.citations.length > 0 && (
                  <section>
                    <h3 style={{ margin: '8px 0' }}>Citations</h3>
                    <ul style={{ margin: 0, paddingLeft: 18 }}>
                      {insightsData.citations.map((c, i) => (
                        <li key={`cit-${i}`}>
                          <button
                            onClick={() => {
                              if (!c) return
                              if (c.filename && c.filename !== currentFile) {
                                pendingPageRef.current = c.page_number ?? null
                                setCurrentFile(c.filename)
                              } else if (c.page_number && viewerApiRef.current?.gotoLocation) {
                                viewerApiRef.current.gotoLocation({ pageNumber: c.page_number })
                              }
                            }}
                            style={{ background: 'transparent', border: 'none', color: '#2563eb', cursor: 'pointer', padding: 0 }}
                            title={`Open ${c.filename || ''} p.${c.page_number || ''}`}
                          >
                            {c.filename || 'document'} p.{c.page_number}
                          </button>
                          {c.snippet && <div style={{ color: '#6b7280', fontSize: 12, marginTop: 2 }}>{c.snippet}</div>}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}