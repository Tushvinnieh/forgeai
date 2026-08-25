import { useState, useEffect, useCallback } from 'react';
import { motion, Variants } from 'framer-motion';
import { 
  Hammer, ShieldCheck, Zap, FileText, ChevronRight, UploadCloud,
  Trash2, RefreshCw, FolderOpen, AlertCircle, Send, MessageSquare, Bot, User, Loader2
} from 'lucide-react';
import { useRef } from 'react';

// --- Types ---
interface Document {
  source: string;
  chunk_count: number;
  total_chars: number;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: { source: string }[];
  timestamp: Date;
}

// --- Animation Variants ---
const fadeInUp: Variants = {
  hidden: { opacity: 0, y: 30 },
  visible: { 
    opacity: 1, 
    y: 0, 
    transition: { duration: 0.6, ease: "easeOut" } 
  }
};

const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: { 
    opacity: 1, 
    transition: { staggerChildren: 0.15 } 
  }
};

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:5000';

export function App() {
  const [activeTab, setActiveTab] = useState('bnb');
  
  // Upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [isUploading, setIsUploading] = useState(false);

  // Documents state
  const [documents, setDocuments] = useState<Document[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);
  const [deletingDoc, setDeletingDoc] = useState<string | null>(null);
  const [isClearing, setIsClearing] = useState(false);

  // Chat state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [selectedSource, setSelectedSource] = useState<string>('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll chat to bottom
  const scrollChatToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollChatToBottom();
  }, [chatMessages]);

  // Handle chat message
  const handleChat = async () => {
    const query = chatInput.trim();
    if (!query || isChatLoading) return;

    // Add user message
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: query,
      timestamp: new Date(),
    };
    setChatMessages((prev) => [...prev, userMsg]);
    setChatInput('');
    setIsChatLoading(true);

    try {
      const payload: { query: string; source?: string } = { query };
      if (selectedSource) payload.source = selectedSource;

      const response = await fetch(`${API_BASE}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (response.ok) {
        const assistantMsg: ChatMessage = {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: data.answer,
          sources: data.sources,
          timestamp: new Date(),
        };
        setChatMessages((prev) => [...prev, assistantMsg]);
      } else {
        const errorMsg: ChatMessage = {
          id: `error-${Date.now()}`,
          role: 'assistant',
          content: `Error: ${data.error || 'Failed to get response'}`,
          timestamp: new Date(),
        };
        setChatMessages((prev) => [...prev, errorMsg]);
      }
    } catch (error) {
      const errorMsg: ChatMessage = {
        id: `error-${Date.now()}`,
        role: 'assistant',
        content: 'Connection failed. Is Flask running on port 5000?',
        timestamp: new Date(),
      };
      setChatMessages((prev) => [...prev, errorMsg]);
      console.error('Chat error:', error);
    } finally {
      setIsChatLoading(false);
    }
  };

  // Fetch documents from backend
  const fetchDocuments = useCallback(async () => {
    setIsLoadingDocs(true);
    try {
      const response = await fetch(`${API_BASE}/api/documents`);
      if (response.ok) {
        const data = await response.json();
        setDocuments(data.documents || []);
      }
    } catch (error) {
      console.error('Failed to fetch documents:', error);
    } finally {
      setIsLoadingDocs(false);
    }
  }, []);

  // Load documents on mount
  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  // Handle file upload
  const handleUpload = async () => {
    if (!selectedFile) return;
    
    setIsUploading(true);
    setUploadStatus('Connecting to ForgeAI backend...');
    
    const formData = new FormData();
    formData.append('file', selectedFile);
    
    try {
      const response = await fetch(`${API_BASE}/api/upload`, {
        method: 'POST',
        body: formData,
      });
      
      const data = await response.json();
      
      if (response.ok) {
        setUploadStatus(`✅ Success! ${data.filename} (${(data.size / 1024).toFixed(1)} KB, ${data.chunks} chunks)`);
        setSelectedFile(null);
        // Reset file input
        const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
        if (fileInput) fileInput.value = '';
        // Refresh document list
        fetchDocuments();
      } else {
        setUploadStatus(`❌ Error: ${data.error}`);
      }
    } catch (error) {
      setUploadStatus('❌ Connection failed. Is Flask running on port 5000?');
      console.error('Upload error:', error);
    } finally {
      setIsUploading(false);
    }
  };

  // Delete a document
  const handleDelete = async (filename: string) => {
    setDeletingDoc(filename);
    try {
      const response = await fetch(`${API_BASE}/api/documents/${encodeURIComponent(filename)}`, {
        method: 'DELETE',
      });
      
      if (response.ok) {
        fetchDocuments();
      } else {
        const data = await response.json();
        console.error('Delete failed:', data.error);
      }
    } catch (error) {
      console.error('Delete error:', error);
    } finally {
      setDeletingDoc(null);
    }
  };

  // Clear all documents
  const handleClearAll = async () => {
    if (!confirm('Are you sure you want to delete ALL documents? This cannot be undone.')) {
      return;
    }
    setIsClearing(true);
    try {
      const response = await fetch(`${API_BASE}/api/documents`, {
        method: 'DELETE',
      });
      
      if (response.ok) {
        setDocuments([]);
      }
    } catch (error) {
      console.error('Clear error:', error);
    } finally {
      setIsClearing(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white selection:bg-blue-500/30">
      
      {/* 1. NAVBAR */}
      <nav className="fixed top-0 w-full z-50 backdrop-blur-xl border-b border-white/5 bg-slate-950/80">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 group cursor-pointer">
            <Hammer className="w-6 h-6 text-blue-500 group-hover:rotate-12 transition-transform duration-300" />
            <div>
              <span className="font-bold text-xl tracking-tight">ForgeAI</span>
            </div>
          </div>
          
          <div className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-300">
            <a href="#features" className="hover:text-white transition-colors">Features</a>
            <a href="#test-backend" className="hover:text-white transition-colors">Test API</a>
            <a href="#documents" className="hover:text-white transition-colors">Documents</a>
            <a href="#chat" className="hover:text-white transition-colors">Chat</a>
            <a href="#tech" className="hover:text-white transition-colors">Tech Stack</a>
          </div>


        </div>
      </nav>

      {/* 2. HERO SECTION */}
      <section className="pt-32 pb-20 px-6 relative overflow-hidden">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[500px] bg-blue-600/10 rounded-full blur-[120px] animate-pulse" style={{ animationDuration: '8s' }} />
        
        <div className="max-w-4xl mx-auto text-center relative z-10">
          <motion.div 
            initial={{ opacity: 0, y: 20 }} 
            animate={{ opacity: 1, y: 0 }} 
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-medium mb-6"
          >
            <ShieldCheck className="w-3 h-3" /> Privacy-First • Open Source • Cloud LLM
          </motion.div>

          <motion.h1 
            initial={{ opacity: 0, scale: 0.95 }} 
            animate={{ opacity: 1, scale: 1 }} 
            transition={{ delay: 0.1 }}
            className="text-5xl md:text-7xl font-bold tracking-tight mb-6 bg-gradient-to-r from-white via-blue-100 to-slate-400 bg-clip-text text-transparent"
          >
            Your Documents.<br />Your AI. Zero Leaks.
          </motion.h1>

          <motion.p 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            transition={{ delay: 0.2 }}
            className="text-lg md:text-xl text-slate-400 max-w-2xl mx-auto mb-10 leading-relaxed"
          >
            Upload PDFs, contracts, or manuals. Get instant, cited answers from a private RAG system that never touches external servers. Answers forged from YOUR private data.
          </motion.p>

          <motion.div 
            initial={{ opacity: 0, y: 20 }} 
            animate={{ opacity: 1, y: 0 }} 
            transition={{ delay: 0.3 }}
            className="flex flex-col sm:flex-row items-center justify-center gap-4"
          >
            <a href="#chat" className="px-8 py-4 rounded-full bg-blue-600 hover:bg-blue-500 transition-all hover:scale-105 shadow-[0_0_30px_rgba(59,130,246,0.3)] font-semibold text-lg flex items-center gap-2">
              Start Forging <ChevronRight className="w-5 h-5" />
            </a>
            <a href="#features" className="px-8 py-4 rounded-full border border-white/10 hover:bg-white/5 transition-all font-medium text-slate-300 hover:text-white">
              Read Architecture Docs
            </a>
          </motion.div>
        </div>
      </section>

      {/* 3. TEST BACKEND + UPLOAD SECTION */}
      <section id="test-backend" className="py-20 px-6 bg-slate-900/30">
        <div className="max-w-2xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            <h2 className="text-2xl font-bold mb-2">Test the Backend Connection</h2>
            <p className="text-slate-400 mb-8 text-sm">Upload files to build your knowledge base.</p>
            
            <div className="p-8 rounded-2xl bg-white/[0.02] border border-white/5 backdrop-blur-sm">
              <div className="mb-6">
                <label className="block text-left text-sm font-medium text-slate-300 mb-2">Select a PDF or TXT file</label>
                <input 
                  type="file" 
                  accept=".pdf,.txt"
                  onChange={(e) => {
                    setSelectedFile(e.target.files?.[0] || null);
                    setUploadStatus('');
                  }}
                  className="w-full p-3 bg-slate-800/50 rounded-lg text-sm border border-white/10 
                             file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 
                             file:text-sm file:font-semibold file:bg-blue-600 file:text-white 
                             hover:file:bg-blue-700 file:transition-colors
                             focus:outline-none focus:border-blue-500/50 transition-colors"
                />
              </div>
              
              <button 
                onClick={handleUpload}
                disabled={!selectedFile || isUploading}
                className="w-full py-3 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:cursor-not-allowed transition-all font-medium flex items-center justify-center gap-2"
              >
                {isUploading ? (
                  <>Processing...</>
                ) : (
                  <>
                    <UploadCloud className="w-4 h-4" /> Upload to ForgeAI Backend
                  </>
                )}
              </button>
              
              {uploadStatus && (
                <motion.p 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`mt-4 text-sm p-3 rounded-lg ${
                    uploadStatus.startsWith('✅') 
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                      : 'bg-red-500/10 text-red-400 border border-red-500/20'
                  }`}
                >
                  {uploadStatus}
                </motion.p>
              )}
            </div>
            
            <p className="mt-4 text-xs text-slate-500">
              Make sure Flask is running on port 5000 before uploading
            </p>
          </motion.div>
        </div>
      </section>

      {/* 4. DOCUMENT MANAGEMENT SECTION */}
      <section id="documents" className="py-20 px-6">
        <div className="max-w-4xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            <div className="flex items-center justify-between mb-8">
              <div>
                <h2 className="text-2xl font-bold mb-2">Knowledge Base</h2>
                <p className="text-slate-400 text-sm">Manage your uploaded documents.</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={fetchDocuments}
                  disabled={isLoadingDocs}
                  className="px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 transition-all text-sm font-medium flex items-center gap-2 disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${isLoadingDocs ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
                {documents.length > 0 && (
                  <button
                    onClick={handleClearAll}
                    disabled={isClearing}
                    className="px-4 py-2 rounded-lg bg-red-600/10 hover:bg-red-600/20 border border-red-500/20 text-red-400 transition-all text-sm font-medium flex items-center gap-2 disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                    {isClearing ? 'Clearing...' : 'Clear All'}
                  </button>
                )}
              </div>
            </div>

            {/* Document List */}
            <div className="rounded-2xl bg-white/[0.02] border border-white/5 overflow-hidden">
              {isLoadingDocs && documents.length === 0 ? (
                <div className="p-12 text-center text-slate-500">
                  <RefreshCw className="w-6 h-6 mx-auto mb-3 animate-spin" />
                  <p className="text-sm">Loading documents...</p>
                </div>
              ) : documents.length === 0 ? (
                <div className="p-12 text-center text-slate-500">
                  <FolderOpen className="w-12 h-12 mx-auto mb-3 opacity-30" />
                  <p className="text-sm">No documents uploaded yet</p>
                  <p className="text-xs text-slate-600 mt-1">Upload a PDF or TXT file above to get started</p>
                </div>
              ) : (
                <div className="divide-y divide-white/5">
                  {documents.map((doc) => (
                    <motion.div
                      key={doc.source}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="flex items-center justify-between p-4 hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-blue-600/10 border border-blue-500/20 flex items-center justify-center">
                          <FileText className="w-5 h-5 text-blue-400" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-white">{doc.source}</p>
                          <p className="text-xs text-slate-500">
                            {doc.chunk_count} chunks • {(doc.total_chars / 1024).toFixed(1)} KB
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            setSelectedSource(doc.source);
                            document.getElementById('chat')?.scrollIntoView({ behavior: 'smooth' });
                          }}
                          className="px-3 py-1.5 rounded-lg bg-blue-600/10 hover:bg-blue-600/20 border border-blue-500/20 text-blue-400 text-xs font-medium transition-all flex items-center gap-1.5"
                        >
                          <MessageSquare className="w-3 h-3" /> Ask AI
                        </button>
                        <button
                          onClick={() => handleDelete(doc.source)}
                          disabled={deletingDoc === doc.source}
                          className="p-2 rounded-lg hover:bg-red-600/10 text-slate-500 hover:text-red-400 transition-all disabled:opacity-50"
                          title="Delete document"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>

            {/* Summary */}
            {documents.length > 0 && (
              <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
                <AlertCircle className="w-3 h-3" />
                <span>
                  {documents.length} document{documents.length !== 1 ? 's' : ''} • {' '}
                  {documents.reduce((sum, d) => sum + d.chunk_count, 0)} total chunks
                </span>
              </div>
            )}
          </motion.div>
        </div>
      </section>

      {/* 5. CHAT SECTION */}
      <section id="chat" className="py-20 px-6 bg-slate-900/30">
        <div className="max-w-3xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            <div className="text-center mb-8">
              <h2 className="text-2xl font-bold mb-2">Ask Your Documents</h2>
              <p className="text-slate-400 text-sm">
                {selectedSource
                  ? <>Asking about <span className="text-blue-400 font-medium">{selectedSource}</span></>
                  : 'Query your knowledge base using AI. Answers are grounded in your uploaded files.'
                }
              </p>
            </div>

            <div className="rounded-2xl bg-white/[0.02] border border-white/5 overflow-hidden">
              {/* Messages area */}
              <div className="h-[400px] overflow-y-auto p-6 space-y-4">
                {chatMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-slate-500">
                    <MessageSquare className="w-12 h-12 mb-3 opacity-30" />
                    <p className="text-sm">Ask a question about your documents</p>
                    <p className="text-xs text-slate-600 mt-1">e.g. "What is the checkout time?"</p>
                  </div>
                ) : (
                  chatMessages.map((msg) => (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      {msg.role === 'assistant' && (
                        <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center flex-shrink-0">
                          <Bot className="w-4 h-4" />
                        </div>
                      )}
                      <div className={`max-w-[80%] ${msg.role === 'user' ? 'order-first' : ''}`}>
                        <div className={`p-4 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap ${
                          msg.role === 'user'
                            ? 'bg-blue-600 rounded-tr-none text-white'
                            : 'bg-white/5 border border-white/5 rounded-tl-none text-slate-200'
                        }`}>
                          {msg.content}
                        </div>
                        {/* Source citations */}
                        {msg.sources && msg.sources.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {msg.sources.map((src, i) => (
                              <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px]">
                                <FileText className="w-2.5 h-2.5" /> {src.source}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      {msg.role === 'user' && (
                        <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center flex-shrink-0">
                          <User className="w-4 h-4" />
                        </div>
                      )}
                    </motion.div>
                  ))
                )}
                {isChatLoading && (
                  <div className="flex gap-3">
                    <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center flex-shrink-0">
                      <Bot className="w-4 h-4" />
                    </div>
                    <div className="bg-white/5 border border-white/5 p-4 rounded-2xl rounded-tl-none">
                      <div className="flex items-center gap-2 text-slate-400 text-sm">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Thinking...</span>
                      </div>
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Input area */}
              <div className="border-t border-white/5 p-4">
                {/* Document filter chips */}
                {documents.length > 0 && (
                  <div className="mb-3 flex flex-wrap gap-2">
                    <button
                      onClick={() => setSelectedSource('')}
                      className={`px-3 py-1 rounded-full text-xs font-medium transition-all border ${
                        selectedSource === ''
                          ? 'bg-blue-600 text-white border-blue-500'
                          : 'bg-white/5 text-slate-400 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      All documents
                    </button>
                    {documents.map((doc) => (
                      <button
                        key={doc.source}
                        onClick={() => setSelectedSource(doc.source)}
                        className={`px-3 py-1 rounded-full text-xs font-medium transition-all border flex items-center gap-1.5 ${
                          selectedSource === doc.source
                            ? 'bg-blue-600 text-white border-blue-500'
                            : 'bg-white/5 text-slate-400 border-white/10 hover:bg-white/10'
                        }`}
                      >
                        <FileText className="w-3 h-3" />
                        {doc.source}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleChat()}
                    placeholder={selectedSource ? `Ask about ${selectedSource}...` : 'Ask about your documents...'}
                    disabled={isChatLoading}
                    className="flex-1 px-4 py-3 bg-slate-800/50 rounded-lg text-sm border border-white/10
                               focus:outline-none focus:border-blue-500/50 transition-colors
                               placeholder:text-slate-500 disabled:opacity-50"
                  />
                  <button
                    onClick={handleChat}
                    disabled={!chatInput.trim() || isChatLoading}
                    className="px-4 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:cursor-not-allowed transition-all flex items-center justify-center"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
                {documents.length === 0 && chatMessages.length === 0 && (
                  <p className="mt-2 text-xs text-slate-600 text-center">
                    Upload documents first to start chatting
                  </p>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 6. PAIN POINTS (Bento Grid) */}
      <section id="features" className="py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <motion.div 
            variants={staggerContainer}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            className="grid md:grid-cols-3 gap-6"
          >
            {[
              { icon: Zap, title: "No Hallucinations", desc: "Grounded strictly in YOUR uploaded data. No made-up facts.", color: "text-yellow-400" },
              { icon: FileText, title: "Instant Retrieval", desc: "Find specific clauses or details in under 2 seconds.", color: "text-blue-400" },
              { icon: ShieldCheck, title: "100% Private", desc: "Your data stays in your knowledge base. Answers are grounded in YOUR documents.", color: "text-emerald-400" }
            ].map((item, i) => (
              <motion.div 
                key={i}
                variants={fadeInUp}
                className="p-8 rounded-2xl bg-white/[0.02] border border-white/5 hover:border-blue-500/30 hover:bg-white/[0.04] transition-all duration-300 group"
              >
                <item.icon className={`w-10 h-10 ${item.color} mb-4 group-hover:scale-110 transition-transform`} />
                <h3 className="text-xl font-bold mb-2">{item.title}</h3>
                <p className="text-slate-400">{item.desc}</p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* 7. INTERACTIVE DEMO PREVIEW */}
      <section className="py-20 px-6 bg-slate-900/50">
        <div className="max-w-4xl mx-auto">
          <motion.div 
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="rounded-2xl overflow-hidden border border-white/10 bg-slate-950 shadow-2xl relative"
          >
            <div className="px-6 py-4 border-b border-white/5 flex items-center gap-3 bg-white/[0.02]">
              <div className="w-3 h-3 rounded-full bg-red-500/50" />
              <div className="w-3 h-3 rounded-full bg-yellow-500/50" />
              <div className="w-3 h-3 rounded-full bg-green-500/50" />
              <span className="ml-2 text-xs text-slate-500 font-mono">forgeai-demo.exe</span>
            </div>
            
            <div className="p-8 space-y-6 min-h-[300px]">
              <div className="flex gap-4">
                <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-xs">U</div>
                <div className="bg-white/5 p-4 rounded-2xl rounded-tl-none max-w-[80%]">
                  <p className="text-sm">What is the checkout time for the Nairobi BnB property?</p>
                </div>
              </div>
              
              <div className="flex gap-4">
                <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center"><Hammer className="w-4 h-4" /></div>
                <div className="bg-blue-600/10 border border-blue-500/20 p-4 rounded-2xl rounded-tl-none max-w-[80%]">
                  <p className="text-sm mb-3">The standard checkout time is <strong>11:00 AM</strong>. Late checkout until 2:00 PM can be arranged for an additional fee of KES 1,500.</p>
                  <div className="inline-flex items-center gap-2 px-2 py-1 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px]">
                    <FileText className="w-3 h-3" /> Source: nairobi_house_manual.pdf (p.3)
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
          <p className="text-center text-slate-500 mt-6 text-sm">Real retrieval. Real citations. No hallucinations.</p>
        </div>
      </section>

      {/* 8. USE CASES TABS */}
      <section className="py-20 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-3xl font-bold mb-12">Built for Every Professional</h2>
          
          <div className="flex justify-center gap-2 mb-12 bg-white/5 p-1 rounded-full inline-flex">
            {[
              { id: 'bnb', label: ' BnB Hosts' },
              { id: 'legal', label: '⚖️ Legal Teams' },
              { id: 'trading', label: ' Traders' }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-6 py-2 rounded-full text-sm font-medium transition-all duration-300 ${
                  activeTab === tab.id ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <motion.div 
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-8 rounded-2xl bg-white/[0.02] border border-white/5 text-left"
          >
            {activeTab === 'bnb' && (
              <>
                <h3 className="text-xl font-bold mb-2">Auto-Answer Guest Questions</h3>
                <p className="text-slate-400">Stop repeating yourself. Upload your house manual and let ForgeAI handle WiFi passwords, checkout times, and local recommendations 24/7.</p>
              </>
            )}
            {activeTab === 'legal' && (
              <>
                <h3 className="text-xl font-bold mb-2">Search Contracts Securely</h3>
                <p className="text-slate-400">Find specific clauses across thousands of pages without uploading sensitive client data to the cloud. Full audit trail included.</p>
              </>
            )}
            {activeTab === 'trading' && (
              <>
                <h3 className="text-xl font-bold mb-2">Query Trading Journals</h3>
                <p className="text-slate-400">Ask "What was my win rate in Q3?" or "Show me all trades where I broke rule #2". Turn your journal into an actionable intelligence engine.</p>
              </>
            )}
          </motion.div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-white/5 py-12 px-6 mt-20">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-2">
            <Hammer className="w-5 h-5 text-blue-500" />
            <span className="font-bold">ForgeAI</span>
          </div>
          
          <div className="flex gap-6 text-slate-400">
            <a href="#" className="hover:text-white transition-colors">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
              </svg>
            </a>
            <a href="#" className="hover:text-white transition-colors">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/>
              </svg>
            </a>
            <a href="#" className="hover:text-white transition-colors">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
              </svg>
            </a>
          </div>
          
          <p className="text-xs text-slate-600">© 2026 ForgeAI</p>
        </div>
      </footer>
    </div>
  );
}
