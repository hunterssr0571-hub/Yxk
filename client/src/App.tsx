import { useState, useEffect, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import axios from 'axios';
import {
  Settings,
  Trash2,
  RefreshCw,
  Search,
  ExternalLink,
  Activity,
  ArrowRight,
  Server,
  Key,
  Eye,
  EyeOff,
  Box,
  X,
  ChevronDown,
  ChevronLeft,
  ArrowUp
} from 'lucide-react';

interface Article {
  id: number;
  source: 'reddit' | 'gdelt' | 'twitter' | 'exa';
  externalId: string;
  title: string;
  content: string;
  url: string;
  publishedAt: string;
  author: string;
  aiScore: number;
  aiCategory: 'S' | 'A' | 'B' | 'C';
  aiSummary: string;
}

interface Settings {
  llm_provider: string;
  llm_api_key: string;
  llm_base_url: string;
  llm_model: string;
}

const SetupGuideModal = ({ isOpen, onOpenSettings, onClose }: { isOpen: boolean; onOpenSettings: () => void; onClose: () => void }) => {
  if (!isOpen) return null;
  return (
    <div 
      className="absolute inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-[20px] keep-px"
      onClick={onClose}
    >
      <div 
        className="bg-white rounded-[32px] w-full max-w-[340px] p-[24px] shadow-2xl animate-in fade-in zoom-in duration-300"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-[64px] h-[64px] bg-blue-50 rounded-[20px] flex items-center justify-center mb-[20px] mx-auto text-blue-600">
          <Activity className="w-[32px] h-[32px]" />
        </div>
        <h2 className="text-[24px] font-bold text-slate-900 text-center mb-[12px]">欢迎使用</h2>
        <p className="text-slate-500 text-center mb-[24px] text-[14px] leading-relaxed">
          开始探索之前，请先配置您的 API 密钥，以便获取最新的 AI 分析。
        </p>
        <button
          onClick={onOpenSettings}
          className="w-full bg-[#3B82F6] text-white py-[16px] rounded-[16px] font-bold text-[16px] flex items-center justify-center gap-[8px] hover:bg-blue-600 transition-colors shadow-lg active:scale-95"
        >
          立即配置 <ArrowRight className="w-[20px] h-[20px]" />
        </button>
      </div>
    </div>
  );
};

const SettingsModal = ({ isOpen, onClose, onSaveSuccess }: { isOpen: boolean; onClose: () => void; onSaveSuccess: () => void }) => {
  const [settings, setSettings] = useState<Settings>({
    llm_provider: 'OpenAI',
    llm_api_key: '',
    llm_base_url: 'https://api.openai.com/v1',
    llm_model: 'gpt-3.5-turbo',
  });
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success?: boolean, message?: string, error?: string } | null>(null);
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [showModelPicker, setShowModelPicker] = useState(false);
  const [showPassword, setShowPassword] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (isOpen) {
      axios.get('/api/settings').then(res => {
        setSettings(res.data);
        if (res.data.llm_model) {
          setAvailableModels([res.data.llm_model]);
        }
      });
    }
  }, [isOpen]);

  const handleSave = async () => {
    try {
      await axios.post('/api/settings', settings);
      onSaveSuccess();
      onClose();
    } catch (err) {
      alert('保存失败');
    }
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await axios.post('/api/test-connection', {
        apiKey: settings.llm_api_key,
        baseUrl: settings.llm_base_url,
        model: settings.llm_model
      });
      if (res.data.success) {
        setTestResult({ success: true, message: res.data.message });
        if (res.data.models && res.data.models.length > 0) {
          setAvailableModels(res.data.models);
        }
      } else {
        setTestResult({ success: false, error: res.data.error || '连接失败' });
      }
    } catch (err: any) {
      setTestResult({ success: false, error: err.response?.data?.error || '请求失败' });
    } finally {
      setIsTesting(false);
    }
  };

  if (!isOpen) return null;

  const togglePassword = (field: string) => {
    setShowPassword(prev => ({ ...prev, [field]: !prev[field] }));
  };

  const InputField = ({ label, field, icon: Icon, placeholder, type: customType }: { label: string, field: keyof Settings, icon: any, placeholder?: string, type?: string }) => (
    <div className="mb-[16px]">
      <label className="block text-[12px] font-bold text-slate-400 mb-[6px] ml-[4px] uppercase tracking-wider">{label}</label>
      <div className="relative group">
        <div className="absolute left-[14px] top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-500 transition-colors pointer-events-none">
          <Icon className="w-[18px] h-[18px]" />
        </div>
        <input
          type={customType || ((field.toLowerCase().includes('key') || field.toLowerCase().includes('secret') || field.toLowerCase().includes('token')) ? (showPassword[field] ? 'text' : 'password') : 'text')}
          value={settings[field]}
          onChange={e => setSettings({ ...settings, [field]: e.target.value })}
          placeholder={placeholder}
          className="w-full bg-slate-50 border-none rounded-[16px] pl-[44px] pr-[70px] py-[16px] text-[16px] focus:ring-2 focus:ring-blue-500/20 transition-all outline-none"
        />
        <div className="absolute right-[12px] top-1/2 -translate-y-1/2 flex items-center gap-[4px]">
          {settings[field] && (
            <button
              onClick={() => setSettings({ ...settings, [field]: '' })}
              className="p-[6px] text-slate-300 hover:text-slate-500 transition-colors"
            >
              <X className="w-[16px] h-[16px]" />
            </button>
          )}
          {(field.toLowerCase().includes('key') || field.toLowerCase().includes('secret') || field.toLowerCase().includes('token')) && (
            <button
              onClick={() => togglePassword(field)}
              className="p-[6px] text-slate-300 hover:text-slate-500 transition-colors"
            >
              {showPassword[field] ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="absolute inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-[20px] keep-px">
      <div className="bg-white rounded-[32px] w-full max-w-[360px] min-h-[500px] max-h-[85%] flex flex-col shadow-2xl overflow-hidden animate-in slide-in-from-bottom duration-300">
        <div className="p-[16px] border-b border-slate-50 flex items-center justify-between flex-shrink-0">
          <h2 className="text-[20px] font-bold text-slate-900">参数配置</h2>
          <button onClick={onClose} className="p-[8px] hover:bg-slate-100 rounded-[12px] transition-colors">
            <Trash2 className="w-[20px] h-[20px] text-slate-400" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-[24px] custom-scrollbar">
          <div className="space-y-[24px]">
            <section>
              <h3 className="text-[12px] font-black text-blue-600 mb-[16px] flex items-center gap-[6px]">
                <Box className="w-[14px] h-[14px]" /> AI 模型配置
              </h3>

              <div className="mb-[16px]">
                <label className="block text-[12px] font-bold text-slate-400 mb-[6px] ml-[4px] uppercase tracking-wider">接口风格</label>
                <div className="flex gap-[8px]">
                  {['OpenAI', 'Anthropic', 'Gemini'].map(p => (
                    <button
                      key={p}
                      onClick={() => setSettings({ ...settings, llm_provider: p })}
                      className={`flex-1 py-[10px] rounded-[12px] text-[13px] font-bold transition-all ${settings.llm_provider === p
                        ? 'bg-blue-600 text-white shadow-md'
                        : 'bg-slate-50 text-slate-500 hover:bg-slate-100'
                        }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <InputField label="API Base URL" field="llm_base_url" icon={Server} placeholder="https://api.openai.com/v1" />
              <InputField label="API Key" field="llm_api_key" icon={Key} placeholder="sk-..." />

              <div className="mb-[16px] relative">
                <label className="block text-[12px] font-bold text-slate-400 mb-[6px] ml-[4px] uppercase tracking-wider">模型名称</label>
                <div className="relative group">
                  <div className="absolute left-[14px] top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-500 transition-colors pointer-events-none z-10">
                    <Activity className="w-[18px] h-[18px]" />
                  </div>

                  <button
                    onClick={() => {
                      if (availableModels.length > 0) setShowModelPicker(true);
                    }}
                    disabled={availableModels.length === 0}
                    className={`w-full bg-slate-50 border-none rounded-[16px] pl-[44px] pr-[16px] py-[16px] text-[15px] font-medium transition-all outline-none text-left flex items-center ${availableModels.length > 0 ? 'text-slate-900 cursor-pointer hover:bg-slate-100' : 'text-slate-300 cursor-not-allowed'
                      }`}
                  >
                    <span className="truncate flex-1">{settings.llm_model || (isTesting ? '正在获取...' : '等待测试后获取')}</span>
                    {availableModels.length > 0 && (
                      <div className="ml-[8px] text-slate-400">
                        <ChevronDown className="w-[18px] h-[18px]" />
                      </div>
                    )}
                  </button>
                </div>
              </div>

              <button
                onClick={handleTestConnection}
                disabled={isTesting}
                className={`w-full py-[12px] rounded-[12px] text-[13px] font-bold border-2 border-dashed transition-all mb-[8px] ${isTesting ? 'opacity-50 cursor-wait' : 'border-blue-100 text-blue-600 hover:bg-blue-50'
                  }`}
              >
                {isTesting ? '正在测试连接...' : '测试连通性'}
              </button>

              {testResult && (
                <div className={`p-[12px] rounded-[12px] text-[12px] font-medium animate-in fade-in slide-in-from-top-2 ${testResult.success ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'
                  }`}>
                  {testResult.success ? testResult.message : testResult.error}
                </div>
              )}
            </section>

          </div>
        </div>

        <div className="p-[24px] border-t border-slate-50 flex gap-[12px] flex-shrink-0">
          <button onClick={onClose} className="flex-1 py-[16px] rounded-[16px] text-slate-500 font-bold text-[16px] hover:bg-slate-50 transition-colors">取消</button>
          <button onClick={handleSave} className="flex-1 py-[16px] rounded-[16px] bg-[#3B82F6] text-white font-bold text-[16px] hover:bg-blue-600 transition-colors shadow-lg active:scale-95">保存配置</button>
        </div>

        {/* Full-Screen Model Picker Overlay */}
        {showModelPicker && (
          <div className="absolute inset-0 bg-white z-[200] flex flex-col animate-in slide-in-from-bottom duration-300">
            <div className="p-[16px] border-b border-slate-50 flex items-center justify-between">
              <button
                onClick={() => setShowModelPicker(false)}
                className="p-[8px] hover:bg-slate-50 rounded-[12px] transition-colors flex items-center gap-[4px] text-blue-600"
              >
                <ChevronLeft className="w-[20px] h-[20px]" />
                <span className="text-[14px] font-bold">返回</span>
              </button>
              <h2 className="text-[16px] font-black text-slate-900 pr-[40px]">选择模型</h2>
              <div></div>
            </div>
            <div className="flex-1 overflow-y-auto custom-scrollbar">
              {availableModels.map(m => (
                <button
                  key={m}
                  onClick={() => {
                    setSettings({ ...settings, llm_model: m });
                    setShowModelPicker(false);
                  }}
                  className={`w-full text-left px-[24px] py-[20px] text-[15px] font-medium transition-colors border-b border-slate-50 ${settings.llm_model === m ? 'text-blue-600 bg-blue-50/50' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                >
                  <div className="break-all">{m}</div>
                </button>
              ))}
            </div>
            <div className="p-[20px] bg-slate-50/50 text-center">
              <p className="text-[12px] text-slate-400 font-medium">共发现 {availableModels.length} 个可用模型</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

function App() {
  const [articles, setArticles] = useState<Article[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  const [showSetupGuide, setShowSetupGuide] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [zoomScale, setZoomScale] = useState(1);
  const [isFetching, setIsFetching] = useState(false);
  const [displayLimit, setDisplayLimit] = useState(60);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toast, setToast] = useState<{ message: string, id: number } | null>(null);
  const articlesRef = useRef<Article[]>([]);
  const [pendingScrollTop, setPendingScrollTop] = useState(false);
  const baseTitleRef = useRef<string>('冲突时间线');

  // 虚拟滚动容器ref
  const parentRef = useRef<HTMLDivElement>(null);

  const showToast = (message: string, duration: number = 2500) => {
    const id = Date.now();
    setToast({ message, id });
    setTimeout(() => {
      setToast(prev => prev?.id === id ? null : prev);
    }, duration);
  };

  const sortArticles = (items: Article[]) =>
    [...items].sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

  const formatTimelineTime = (value: string) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getScoreTag = (score: number) => {
    if (score >= 9) return { label: `S ${score}/10`, className: 'bg-red-100 text-red-600' };
    if (score >= 7) return { label: `A ${score}/10`, className: 'bg-amber-100 text-amber-600' };
    if (score >= 4) return { label: `B ${score}/10`, className: 'bg-blue-100 text-blue-600' };
    return { label: `C ${score}/10`, className: 'bg-slate-200 text-slate-600' };
  };

  useEffect(() => {
    articlesRef.current = articles;
  }, [articles]);

  useEffect(() => {
    baseTitleRef.current = document.title || '冲突时间线';
    const handleVisibility = () => {
      if (!document.hidden) {
        setUnreadCount(0);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  useEffect(() => {
    document.title = unreadCount > 0 ? `(${unreadCount}) ${baseTitleRef.current}` : baseTitleRef.current;
  }, [unreadCount]);

  // 计算zoom缩放比例，抵消vw单位在大屏幕上的放大效果
  useEffect(() => {
    const updateZoom = () => {
      // 模拟框内部宽度是370px (390-20border)
      // vw是基于浏览器视口计算的，需要缩放回390px视口的效果
      const targetViewport = 390;
      const actualViewport = window.innerWidth;
      if (actualViewport > 500) {
        // PC端：缩放回目标视口尺寸
        setZoomScale(targetViewport / actualViewport);
      } else {
        // 移动端：不缩放
        setZoomScale(1);
      }
    };
    updateZoom();
    window.addEventListener('resize', updateZoom);
    return () => window.removeEventListener('resize', updateZoom);
  }, []);

  const fetchArticles = async (isInitialLoad = false, limit?: number) => {
    setIsFetching(true);
    try {
      const res = await axios.get('/api/articles', { params: { limit: limit ?? displayLimit } });
      // 只在首次加载且文章为空时显示设置引导
      if (isInitialLoad && res.data.length === 0) {
        // 检查是否已配置API密钥
        const settingsRes = await axios.get('/api/settings');
        if (!settingsRes.data.llm_api_key) {
          setShowSetupGuide(true);
        }
      }
      setArticles(sortArticles(res.data));
    } catch (err) {
      console.error('Failed to fetch articles');
    } finally {
      setIsFetching(false);
    }
  };

  useEffect(() => {
    fetchArticles(true); // 首次加载

    // SSE Setup
    const eventSource = new EventSource('/api/events');

    eventSource.onmessage = async (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload.type !== 'update') return;

        const newCount = Number(payload.newCount || 0);
        if (newCount <= 0) {
          showToast('扫描完成，暂无新事件');
          return;
        }

        const prevCount = articlesRef.current.length;
        const nextLimit = Math.min(displayLimit + newCount, 200);
        setDisplayLimit(nextLimit);
        const res = await axios.get('/api/articles', { params: { limit: nextLimit } });
        const latestCount = res.data.length;
        setArticles(sortArticles(res.data));

        if (latestCount > prevCount && document.hidden) {
          setUnreadCount(prev => prev + (latestCount - prevCount));
        }
        showToast(`新增 ${latestCount - prevCount} 条冲突事件`);
      } catch (err) {
        console.error('Failed to parse SSE update', err);
      }
    };

    eventSource.onerror = (err) => {
      console.error('EventSource failed:', err);
      eventSource.close();
      // Retry after some time
      setTimeout(() => {
        window.location.reload();
      }, 5000);
    };

    return () => {
      eventSource.close();
    };
  }, []);

  const handleRefresh = async () => {
    setIsFetching(true);
    showToast('正在扫描冲突事件...');
    try {
      // Trigger a new pipeline run
      await axios.post('/api/trigger');
      // Initial fetch to show current state
      await fetchArticles(false, displayLimit);
      showToast('扫描完成');
    } catch (err) {
      console.error('Failed to trigger refresh');
      showToast('扫描启动失败');
      setIsFetching(false);
    }
  };

  const handleClearArticles = async () => {
    if (window.confirm('确定要清空所有文章吗？')) {
      try {
        await axios.post('/api/articles/clear');
        setArticles([]);
        showToast('所有资讯已清空');
      } catch (err) {
        console.error('Failed to clear articles');
        showToast('清空失败');
      }
    }
  };

  const filteredArticles = articles
    .filter(a => searchQuery === '' || a.title.toLowerCase().includes(searchQuery.toLowerCase()));

  // 虚拟滚动配置 - 使用动态测量获取实际高度
  // 固定间距24px，需要在测量时添加到高度中
  const fixedGap = 24;
  const baseCardHeight = 230 + fixedGap; // 估计高度 + 间距
  const adjustedHeight = zoomScale < 1 ? baseCardHeight / zoomScale : baseCardHeight;
  const rowVirtualizer = useVirtualizer({
    count: filteredArticles.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => adjustedHeight,
    overscan: 3,
    measureElement: (element) => {
      // 动态测量实际高度，并添加固定间距
      const height = element.getBoundingClientRect().height;
      const measuredHeight = zoomScale < 1 ? height / zoomScale : height;
      // 添加固定间距（也需要根据zoom调整）
      const gapAdjusted = zoomScale < 1 ? fixedGap / zoomScale : fixedGap;
      return measuredHeight + gapAdjusted;
    },
  });

  useEffect(() => {
    if (!pendingScrollTop || isFetching) return;
    requestAnimationFrame(() => {
      parentRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      rowVirtualizer.scrollToIndex(0, { align: 'start' });
    });
    setPendingScrollTop(false);
  }, [pendingScrollTop, isFetching, filteredArticles.length, rowVirtualizer]);

  useEffect(() => {
    if (!parentRef.current) return;
    requestAnimationFrame(() => {
      rowVirtualizer.measure();
    });
  }, [filteredArticles.length, zoomScale, rowVirtualizer]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-start sm:py-[40px]">
      {/* Mobile Frame - Managed by CSS to stay fixed on PC */}
      <div className="mobile-frame keep-px">
        {/* Interior Wrapper - 使用zoom抵消vw放大效果 */}
        <div 
          className="flex-1 flex flex-col h-full w-full relative"
          style={{ zoom: zoomScale }}
        >
          {/* Status Bar */}
          <div className="h-[44px] bg-white flex items-center justify-between px-[12px] text-[14px] font-semibold text-slate-900 flex-shrink-0">
            <span>9:41</span>
            <div className="flex gap-[6px] items-center">
              <div className="flex gap-[2px]">
                <div className="w-[6px] h-[6px] bg-slate-900 rounded-full"></div>
                <div className="w-[6px] h-[6px] bg-slate-900 rounded-full"></div>
                <div className="w-[6px] h-[6px] bg-slate-900 rounded-full"></div>
              </div>
            </div>
          </div>

          {/* Content Area - 虚拟滚动容器 */}
          <div ref={parentRef} className="flex-1 overflow-y-auto bg-white custom-scrollbar" style={{ height: 'calc(100% - 44px)' }}>
            {/* Header */}
            <div className="px-[12px] pt-[12px] pb-[16px]">
              <div className="flex items-center justify-between mb-[24px]">
                <h1 className="text-[28px] font-bold text-[#1E293B] tracking-tight">冲突时间线</h1>
                <div className="flex items-center gap-[16px] text-slate-400">
                  <button onClick={() => setShowSettings(true)} className="hover:text-blue-600 transition-colors">
                    <Settings className="w-[20px] h-[20px]" />
                  </button>
                  <button onClick={handleClearArticles} className="hover:text-red-500 transition-colors">
                    <Trash2 className="w-[20px] h-[20px]" />
                  </button>
                  <button
                    onClick={handleRefresh}
                    disabled={isFetching}
                    className={`hover:text-blue-500 transition-all ${isFetching ? 'text-blue-500 opacity-50 cursor-not-allowed' : ''}`}
                  >
                    <RefreshCw className={`w-[20px] h-[20px] ${isFetching ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Search Bar */}
              <div className="relative mb-[24px]">
                <Search className="absolute left-[16px] top-1/2 -translate-y-1/2 text-slate-400 w-[18px] h-[18px]" />
                <input
                  type="text"
                  placeholder="搜索..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-[44px] pr-[16px] py-[12px] bg-[#F1F5F9] border-none rounded-[16px] text-[14px] focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
                />
              </div>
            </div>

            {/* Hot Topics Header */}
            <div className="px-[12px] mb-[16px] border-t border-slate-100 pt-[20px]">
              <h2 className="text-[14px] font-semibold text-slate-400 mb-[16px]">最新事件 ({filteredArticles.length})</h2>
            </div>

            {/* Article Cards - 使用flex布局和固定gap间距 */}
            <div className="px-[12px] pb-[32px]">
              {filteredArticles.length === 0 ? (
                <div className="text-center py-[48px] text-slate-400 bg-slate-50 rounded-[24px] border-[2px] border-dashed border-slate-100">
                  <Activity className="mx-auto mb-[8px] opacity-20 w-[32px] h-[32px]" />
                  <p className="text-[14px] font-medium">暂无更多精彩内容</p>
                </div>
              ) : (
                <div
                  style={{
                    height: `${rowVirtualizer.getTotalSize()}px`,
                    width: '100%',
                    position: 'relative',
                  }}
                >
                  {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                    const article = filteredArticles[virtualRow.index];
                    const scoreTag = getScoreTag(article.aiScore);
                    return (
                      <div
                        key={article.id}
                        data-index={virtualRow.index}
                        ref={rowVirtualizer.measureElement}
                        style={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          width: '100%',
                          transform: `translateY(${virtualRow.start}px)`,
                        }}
                      >
                        <div className="relative pl-[28px]">
                          <div className="absolute left-[10px] top-[12px] bottom-[12px] w-[2px] bg-slate-200"></div>
                          <div className={`absolute left-[4px] top-[18px] w-[14px] h-[14px] rounded-full border-[2px] border-white shadow ${
                            article.aiCategory === 'S' ? 'bg-[#EF4444]' :
                            article.aiCategory === 'A' ? 'bg-[#F59E0B]' :
                            article.aiCategory === 'B' ? 'bg-[#3B82F6]' :
                            'bg-[#64748B]'
                          }`}></div>
                          <div 
                            className={`rounded-[24px] p-[20px] shadow-[0_8px_30px_rgba(0,0,0,0.04)] border hover:shadow-[0_12px_40px_rgba(0,0,0,0.08)] transition-all duration-300 ${
                            article.aiCategory === 'S' ? 'bg-red-50 border-red-100' :
                            article.aiCategory === 'A' ? 'bg-amber-50 border-amber-100' :
                            article.aiCategory === 'B' ? 'bg-blue-50 border-blue-100' :
                            'bg-slate-50 border-slate-100'
                          }`}
                          >
                            <div className="flex items-center gap-[8px] text-[12px] text-slate-400 font-bold mb-[10px]">
                              <span>{formatTimelineTime(article.publishedAt)}</span>
                              <span className="w-[4px] h-[4px] bg-slate-300 rounded-full"></span>
                              <span className="uppercase">{article.source}</span>
                              <span className={`px-[8px] py-[2px] rounded-full text-[11px] font-extrabold ${scoreTag.className}`}>
                                {scoreTag.label}
                              </span>
                            </div>
                          <div className="flex items-start gap-[16px]">
                            {/* Category Avatar */}
                            <div className={`w-[48px] h-[48px] rounded-[16px] flex-shrink-0 flex items-center justify-center text-white font-black text-[20px] shadow-lg transition-transform hover:scale-105 ${article.aiCategory === 'S' ? 'bg-[#EF4444]' :
                              article.aiCategory === 'A' ? 'bg-[#F59E0B]' :
                                article.aiCategory === 'B' ? 'bg-[#3B82F6]' :
                                  'bg-[#64748B]'
                              }`}>
                              {article.aiCategory}
                            </div>

                            {/* Text Content */}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-[8px] mb-[4px]">
                                <h3 className="font-extrabold text-[#1E293B] text-[16px] leading-tight line-clamp-2">
                                  {article.title}
                                </h3>
                                {article.aiCategory === 'S' && (
                                  <div className="text-[#F59E0B] mt-[6px] flex-shrink-0" style={{ transform: zoomScale < 1 ? `translateY(1px) scale(${0.9 / zoomScale})` : 'translateY(1px) scale(0.9)', transformOrigin: 'top right' }}>
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                                      <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                                    </svg>
                                  </div>
                                )}
                              </div>
                              <p 
                                className="text-[14px] text-slate-500 mb-[12px] line-clamp-2 leading-relaxed font-medium cursor-help"
                                title={article.aiSummary}
                              >
                                {article.aiSummary}
                              </p>
                              <div className="flex items-center gap-[8px] text-[12px] text-slate-400 font-bold whitespace-nowrap overflow-hidden">
                                <span className="truncate max-w-[120px]">作者: {article.author || '未知'}</span>
                                <span className="w-[4px] h-[4px] bg-slate-300 rounded-full flex-shrink-0"></span>
                                <span className="flex-shrink-0">评分: {article.aiScore}/10</span>
                              </div>
                            </div>
                          </div>

                          {/* View Details Link */}
                          <div className="mt-[16px] pt-[12px] border-t border-slate-50 flex justify-end">
                            <a
                              href={article.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-[6px] text-[14px] text-[#3B82F6] font-extrabold hover:gap-[10px] transition-all"
                            >
                              查看详情 <ExternalLink className="w-[14px] h-[14px]" />
                            </a>
                          </div>
                        </div>
                      </div>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Modals are now inside the scaled interior wrapper */}
          <SetupGuideModal isOpen={showSetupGuide} onOpenSettings={() => { setShowSetupGuide(false); setShowSettings(true); }} onClose={() => setShowSetupGuide(false)} />
          <SettingsModal isOpen={showSettings} onClose={() => setShowSettings(false)} onSaveSuccess={() => { fetchArticles(); showToast('配置已保存'); }} />

          {/* 回到顶部按钮 */}
          <button
            onClick={() => {
              if (isFetching) {
                setPendingScrollTop(true);
                showToast('列表更新中，完成后将回到顶部');
                return;
              }
              setPendingScrollTop(true);
            }}
            className="absolute bottom-[100px] right-[20px] w-[44px] h-[44px] bg-blue-500 hover:bg-blue-600 text-white rounded-full shadow-lg flex items-center justify-center transition-all z-[1000]"
          >
            <ArrowUp className="w-[20px] h-[20px]" />
          </button>

          {/* Toast Notification */}
          {toast && (
            <div className="absolute bottom-[40px] left-0 right-0 px-[20px] flex justify-center pointer-events-none z-[2000]">
              <div className="bg-slate-900/90 backdrop-blur-md text-white px-[16px] py-[10px] rounded-[24px] text-[13px] font-bold shadow-[0_10px_40px_rgba(0,0,0,0.3)] animate-in fade-in slide-in-from-bottom-4 duration-300 max-w-[280px] break-all text-center">
                {toast.message}
              </div>
            </div>
          )}
        </div>
      </div >
    </div >
  );
}

export default App;
