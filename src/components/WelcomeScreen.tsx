import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Localized, useLanguage } from '../utils/i18n';

interface WelcomeScreenProps {
  loading: boolean;
  onGoogleLogin: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export function WelcomeScreen({
  loading,
  onGoogleLogin,
  theme,
  onToggleTheme,
}: WelcomeScreenProps) {
  const { language, setLanguage } = useLanguage();
  const [imgError, setImgError] = useState(false);

  return (
    <Localized>
    <div className="relative isolate min-h-screen w-full overflow-hidden flex flex-col items-center justify-center px-4 py-10 bg-[#eef4f3] dark:bg-[#071522] text-slate-900 dark:text-slate-100">
      {/* Soft industrial-tech welcome backdrop */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_15%_18%,rgba(24,125,115,0.20),transparent_38%),radial-gradient(ellipse_at_88%_78%,rgba(196,85,8,0.16),transparent_36%),linear-gradient(135deg,#f8fbfa_0%,#e7f0ee_48%,#f7f2e9_100%)] dark:bg-[radial-gradient(ellipse_at_15%_18%,rgba(24,125,115,0.28),transparent_38%),radial-gradient(ellipse_at_88%_78%,rgba(196,85,8,0.16),transparent_36%),linear-gradient(135deg,#071522_0%,#102638_52%,#111b2a_100%)]" />
        <div className="absolute inset-0 opacity-[0.22] dark:opacity-[0.12] bg-[linear-gradient(rgba(22,39,54,0.12)_1px,transparent_1px),linear-gradient(90deg,rgba(22,39,54,0.12)_1px,transparent_1px)] bg-[size:42px_42px] [mask-image:linear-gradient(to_bottom,black,transparent_88%)]" />
        <div className="absolute -top-32 -left-28 h-80 w-80 rounded-full bg-teal-400/20 blur-3xl" />
        <div className="absolute -bottom-36 -right-24 h-96 w-96 rounded-full bg-orange-400/15 blur-3xl" />
      </div>
      <div className="absolute top-4 right-4 flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
          aria-pressed={theme === 'dark'}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-100"
        >
          {theme === 'dark' ? <Sun className="h-3.5 w-3.5 text-amber-500" /> : <Moon className="h-3.5 w-3.5 text-blue-500" />}
          <span>{theme === 'dark' ? 'Sáng' : 'Tối'}</span>
        </button>
        <select aria-label="Language / Ngôn ngữ / 语言" value={language} onChange={(event) => setLanguage(event.target.value as 'vi' | 'en' | 'zh')} className="h-9 px-3 text-xs font-semibold bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md">
          <option value="vi">VN</option><option value="en">EN</option><option value="zh">中文</option>
        </select>
      </div>
      <div className="w-full max-w-xl flex flex-col items-center text-center">
        {/* Minimalist Factory Icon */}
        <div className="mb-2 text-[#475569] dark:text-slate-300" aria-hidden="true">
          <svg
            width="36"
            height="36"
            viewBox="0 0 36 36"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M6 30V15L14 20V15L22 20V14H30V30H6Z"
              stroke="#C45508"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M9 15V9.5C9 8 10.5 7 12 7"
              stroke="#187D73"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M25 14V8.5C25 7.5 26 6.5 27.5 6.5"
              stroke="#187D73"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M11 25H13M17 25H19M23 25H25"
              stroke="#162736"
              className="dark:stroke-slate-300"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Kicker */}
        <p className="text-[11px] font-semibold tracking-[0.26em] text-slate-600 dark:text-slate-400">
          OPM TRACKING
        </p>

        {/* Welcome Greeting */}
        <p className="mt-3 text-base sm:text-lg font-normal text-slate-700 dark:text-slate-300">
          Chào mừng bạn đến với
        </p>

        {/* Display Headline */}
        <h1 className="mt-1 text-3xl sm:text-[38px] font-bold font-display leading-[1.18] tracking-tight text-balance max-w-md">
          <span className="text-[#187D73] dark:text-teal-400">Theo dõi</span>{' '}
          <span className="text-[#162736] dark:text-slate-100">
            tiến độ nhà máy sản xuất
          </span>{' '}
          <span className="text-[#C45508] dark:text-amber-400">điện tử</span>
        </h1>

        {/* Isometric Factory Artwork Card */}
        <div className="mt-6 w-full max-w-[460px] rounded-2xl overflow-hidden bg-[#0B192C] border border-slate-200/70 dark:border-slate-800 shadow-[0_22px_52px_rgba(15,23,42,0.18)]">
          {!imgError ? (
            <img
              src="/src/assets/images/welcome_factory_isometric_1796831774984.jpg"
              alt="Minh họa dây chuyền sản xuất điện tử thông minh"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full aspect-[4/3] object-cover block"
            />
          ) : (
            <div className="w-full aspect-[4/3] flex flex-col items-center justify-center p-8 bg-gradient-to-br from-[#0B192C] via-[#102542] to-[#0A1424] text-slate-200">
              <p className="text-sm font-semibold text-teal-300">OPM Tracking</p>
              <p className="text-xs text-slate-400 mt-1">
                Hệ thống theo dõi tiến độ SMT · CG/BG · FATP · Packing
              </p>
            </div>
          )}
        </div>

        {/* Floating Sign in with Google Button */}
        <button
          type="button"
          onClick={onGoogleLogin}
          disabled={loading}
          className="mt-7 inline-flex items-center justify-center gap-3 px-8 py-3.5 rounded-full bg-white dark:bg-slate-100 text-slate-800 text-sm font-semibold border border-slate-200/90 shadow-[0_10px_28px_rgba(15,23,42,0.12)] hover:shadow-[0_14px_34px_rgba(15,23,42,0.18)] hover:-translate-y-0.5 active:translate-y-0 transition-all disabled:opacity-60 cursor-pointer whitespace-nowrap"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 48 48"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <path
              fill="#EA4335"
              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
            />
            <path
              fill="#4285F4"
              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
            />
            <path
              fill="#FBBC05"
              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
            />
            <path
              fill="#34A853"
              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
            />
          </svg>
          <span>{loading ? 'Đang kết nối Google...' : 'Sign in with Google'}</span>
        </button>

        {/* Privacy Caption */}
        <p className="mt-4 max-w-lg text-sm sm:text-base font-semibold tracking-wide text-[#187D73] dark:text-teal-300 leading-relaxed">
          Kết nối tiến độ · Đồng hành chất lượng · Bứt phá mục tiêu
        </p>

      </div>
    </div>
    </Localized>
  );
}
