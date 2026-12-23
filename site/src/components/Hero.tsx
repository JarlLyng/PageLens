import { PopupMock } from './PopupMock'
import { StoreBadge } from './StoreBadge'
import { GITHUB_URL, storeLink } from '../config'

export function Hero() {
  return (
    <header className="border-b border-ij-border">
      <nav className="mx-auto flex max-w-content items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2">
          {/* The app icon, as the extension's popup shows it (#137). */}
          <img
            src="/favicon.svg"
            alt=""
            width={32}
            height={32}
            className="shrink-0"
          />
          <span className="wordmark text-lg font-semibold">PageLens</span>
        </div>
        <div className="flex items-center gap-3 sm:gap-6">
          {/* Under 360px the link would run into the name. The page links to
              the guide further down too. */}
          <a
            href="/guide/"
            className="hidden min-[360px]:inline text-sm font-medium text-ij-text-secondary transition-colors hover:text-ij-text"
          >
            Guide
          </a>
          {/* Below sm there is room for one text link beside the button. */}
          <a
            href={GITHUB_URL}
            className="hidden text-sm font-medium sm:inline text-ij-text-secondary transition-colors hover:text-ij-text"
          >
            GitHub
          </a>
          {/* A text link, not a second badge: one badge per layout. */}
          <a
            {...storeLink('nav')}
            target="_blank"
            rel="noopener"
            className="whitespace-nowrap rounded-ij-md bg-ij-primary px-3 py-2 text-sm sm:px-4 font-semibold text-ij-on-primary transition-colors hover:bg-ij-primary-hover"
          >
            Add to Chrome
          </a>
        </div>
      </nav>

      <div className="mx-auto grid max-w-content items-center gap-12 px-6 py-16 md:grid-cols-2 md:py-24">
        <div className="flex flex-col gap-6">
          <span className="w-fit rounded-full bg-ij-primary-subtle px-3 py-1 text-xs font-semibold text-ij-primary">
            Chrome extension
          </span>
          {/* md:leading-none holds the pre-Tailwind-4 rendering. In v3 the
              font-size utility's own line-height beat leading-tight; v4 lets
              leading-tight win, which added 36px to this heading. */}
          <h1 className="text-4xl font-bold leading-tight md:text-5xl md:leading-none">
            See the carbon footprint of any web page.
          </h1>
          <p className="max-w-md text-lg text-ij-text-secondary">
            PageLens estimates a page&rsquo;s digital emissions and turns them
            into an actionable A&ndash;F Eco Score — with concrete ways to make
            the web lighter.
          </p>
          <div className="flex flex-wrap items-start gap-3">
            <StoreBadge placement="hero" />
            {/* The badge's height, which the store's rules set at 58px, so
                the two sit level beside each other. */}
            <a
              href="#how"
              className="flex h-[58px] items-center rounded-ij-md border border-ij-border px-5 font-semibold text-ij-text transition-colors hover:border-ij-border-strong"
            >
              How it works
            </a>
          </div>
          <p className="text-xs text-ij-text-tertiary">
            Open methodology · Powered by CO2.js &amp; The Green Web Foundation
          </p>
        </div>

        <div className="flex justify-center md:justify-end">
          <PopupMock />
        </div>
      </div>
    </header>
  )
}
