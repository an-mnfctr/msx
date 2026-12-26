// Runs inside the linked page. Only handle keys actually delivered by the host.
(() => {
  const $ = s => document.querySelector(s)
  const keys = {13:'Enter',37:'ArrowLeft',38:'ArrowUp',39:'ArrowRight',40:'ArrowDown',
    10009:'Back',461:'Back',415:'MediaPlay',19:'MediaPause',10252:'MediaPlayPause',
    412:'MediaRewind',417:'MediaFastForward',413:'MediaStop'}
  const visible = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden'
    && !el.closest('[hidden],[inert],[aria-hidden=true]')
  function select(el) {
    if (!el) return
    el.focus({preventScroll:true})
    el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
  }
  const nav = () => $('nav .active') || $('nav button')
  select(nav())
  let origin
  document.addEventListener('click', e => {
    if (!$('dialog[open]')) origin = e.target.closest('button,summary,a')
  }, true)
  function back() {
    if ($('#episodePicker:not([hidden])')) { $('#p-episodes').click(); return true }
    const menu = $('#subMenu:not([hidden])')
    if (menu) { $('.stage [aria-expanded=true][aria-controls=subMenu]')?.click(); return true }
    if ($('.stage .device:not([hidden])')) { $('#p-gear').click(); select($('#p-gear')); return true }
    if ($('#voiceList:not([hidden])')) { $('#voices').click(); select($('#voices')); return true }
    const details = document.activeElement.closest('details[open]')
    if (details) { details.open=false; select(details.querySelector('summary')); return true }
    if ($('#toCard')) { $('#toCard').click(); return true }
    const modal = $('dialog[open]')
    if (!window.frameBack?.()) return false
    const saved = modal && origin
    requestAnimationFrame(() => {
      if (!$('dialog[open]')) select(saved?.isConnected ? saved : nav())
    })
    return true
  }
  function move(key, current) {
    const horizontal = /Left|Right/.test(key)
    const sign = /Left|Up/.test(key) ? -1 : 1
    const root = $('#subMenu:not([hidden]),#episodePicker:not([hidden]),.stage .device:not([hidden]),#voiceList:not([hidden])') || $('dialog[open]') || document
    const items = [...root.querySelectorAll('button:enabled,summary,input:enabled,select:enabled,a[href],[tabindex]')]
      .filter(el => el.tabIndex>=0 && visible(el))
    if (!items.includes(current)) return select(items[0])
    if (key==='ArrowUp' && current.closest('.myTabs')) return select($('[data-mine=sources]'))
    if (key==='ArrowDown' && current.matches('[data-mine=sources][aria-pressed=true]')) return select($('.kpRelay summary'))
    if (key==='ArrowDown' && current.matches('.kpRelay:not([open]) summary')) return select($('#sourceConnect:not([hidden]),#sourceLogout:not([hidden])'))
    if (key==='ArrowDown' && current.matches('.kpRelay[open] summary')) return select($('.kpRelay button[type=submit]'))
    if (current.matches('header button') && key==='ArrowDown') {
      const first=$('.hero .primary,.filters summary,.myTabs [aria-pressed=true],main input[type=search]')
      if (first) return select(first)
    }
    if (key==='ArrowUp' && current.matches('.filters summary,.myTitle button')) return select(nav())
    if (key==='ArrowUp' && current.closest('.hero')) return select(nav())
    if (current.matches('video')) return select($(key==='ArrowUp'?'#toCard':'#p-play') || $('#p-play'))
    if (current.closest('.transport') && key==='ArrowDown') return select($('.nextEpisode,.previousEpisode') || $('.timeline input'))
    if (current.closest('.tvEpisodes') && !horizontal) return select($(sign>0?'.timeline input':'#p-play'))
    if (current.closest('.timeline') && !horizontal) return select(sign>0 ? $('#quality') : $('.tvEpisodes button') || $('#p-play'))
    if (current.closest('.bottom') && key==='ArrowUp') return select($('.timeline input'))
    const a=current.getBoundingClientRect()
    let best, score=Infinity
    for (const el of items) {
      if (el===current || el.matches('video')) continue
      const b=el.getBoundingClientRect()
      const dx=b.left+b.width/2-a.left-a.width/2, dy=b.top+b.height/2-a.top-a.height/2
      const advance=sign*(horizontal?dx:dy), offset=Math.abs(horizontal?dy:dx)
      if (advance<3) continue
      const overlap=horizontal ? b.top<a.bottom && b.bottom>a.top : b.left<a.right && b.right>a.left
      if (horizontal && !overlap) continue
      if (!horizontal && current.closest('.line:not(.grid)')?.contains(el)) continue
      const cost=advance+offset*1.6+(overlap?0:innerHeight)
      if (cost<score) { score=cost; best=el }
    }
    select(best)
  }
  window.addEventListener('keydown', e => {
    const key=keys[e.keyCode] || e.key
    const current=document.activeElement, video=$('.stage video')
    const consume=()=>{ e.preventDefault(); e.stopImmediatePropagation() }
    if (e.isComposing) return
    if (['Back','Escape','BrowserBack','MediaStop'].includes(key)) {
      if (e.repeat || back()) consume()
      return
    }
    if (current.matches('input:not([type=range]):not([type=checkbox]),textarea,select') && !/ArrowUp|ArrowDown/.test(key)) return
    if (video) {
      $('.stage').dispatchEvent(new Event('pointermove'))
      if (key==='MediaPlayPause' || key==='Enter' && current===video ||
          key==='MediaPlay' && video.paused || key==='MediaPause' && !video.paused) {
        consume(); if (!e.repeat) $('#p-play').click(); return
      }
      if (/MediaRewind|MediaFastForward/.test(key) ||
          (current===video || current.closest('.timeline')) && /ArrowLeft|ArrowRight/.test(key)) {
        consume(); $(/Left|Rewind/.test(key)?'#p-back':'#p-forward').click(); return
      }
    }
    if (key==='Enter' && current===document.body) { consume(); select(nav()); return }
    if (!/^Arrow/.test(key)) return
    if (current.matches('input[type=range]') && /Left|Right/.test(key)) return
    consume()
    move(key,current)
  },true)
})()
