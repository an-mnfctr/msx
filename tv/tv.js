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
  const main = $('main')
  const identity = button => button.dataset.identity ||
    (button.dataset.detail ? 'kp:'+button.dataset.detail : button.querySelector('span')?.textContent)
  const shelf = button => button.closest('section')?.querySelector('h2')?.textContent
  let origin, pending
  function remember(el) {
    const line=el.closest('.line')
    return {el,tab:nav(),key:identity(el),shelf:shelf(el),top:el.getBoundingClientRect().top,
      index:line ? [...line.querySelectorAll('.card')].indexOf(el) : -1,left:line?.scrollLeft}
  }
  function restore() {
    const saved=pending
    pending=null
    if (!saved || saved.tab!==nav() || $('dialog[open]')) return
    if (saved.filter) {
      const target=saved.filter==='extras' ? $('.extraToggle') :
        $('.filters [data-filter="'+saved.filter+'"]')?.closest('details').querySelector('summary')
      return select(target || $('main button') || nav())
    }
    if (saved.el.isConnected && visible(saved.el)) return select(saved.el)
    let target
    if (saved.el.matches('.card')) {
      const cards=[...main.querySelectorAll('.card')].filter(visible)
      const row=cards.filter(el=>shelf(el)===saved.shelf)
      target=row.find(el=>identity(el)===saved.key) || cards.find(el=>identity(el)===saved.key) ||
        row[Math.min(saved.index,row.length-1)]
    } else if (saved.el.closest('.hero')) {
      target=$(saved.el.matches('[data-detail]') ? '.hero .detail' : '.hero .primary')
    }
    if (!target) return select($('[data-mine][aria-pressed=true],.hero .primary,main input[type=search]') || nav())
    const line=target.closest('.line')
    if (line) line.scrollLeft=saved.left
    window.scrollBy(0,target.getBoundingClientRect().top-saved.top)
    select(target)
  }
  // A refresh replaces the entire shelf. Wait for the matching render, not a timer.
  main.addEventListener('frameRendered',restore)
  document.addEventListener('click', e => {
    const el=e.target.closest('button,summary,a')
    if (el?.id==='close') pending=origin
    if (!el || $('dialog[open]')) return
    origin=remember(el)
    pending=el.dataset.filter ? {tab:nav(),filter:el.dataset.filter} : null
  }, true)
  for (const type of ['submit','reset']) main.addEventListener(type,e=>{
    if (e.target.matches('.catalogExtras')) pending={tab:nav(),filter:'extras'}
  },true)
  document.addEventListener('click',e=>{
    if (e.target.closest('#p-gear')) select($('.stage .device:not([hidden]) .fontSizes button[aria-pressed=true]'))
    if (e.target.closest('#close') && pending?.el?.isConnected) restore()
  })

  // Let the web client save search history before moving out of the text field.
  let outdated, waiting
  const searchField='main input[type=search]'
  const searchResults=new MutationObserver(focusResults)
  function stopWaiting() {
    searchResults.disconnect()
    waiting=null
  }
  function focusResults() {
    if (!waiting?.isConnected || waiting!==document.activeElement) return stopWaiting()
    const card=$('#results .card')
    if (!card || outdated?.contains(card)) return
    stopWaiting()
    select(card)
  }
  main.addEventListener('input',e=>{
    if (!e.target.matches(searchField)) return
    stopWaiting()
    outdated=$('#primaryResults')
  })
  main.addEventListener('keydown',e=>{
    if (!e.target.matches(searchField) || e.isComposing || e.key!=='Enter') return
    e.preventDefault()
    stopWaiting()
    waiting=e.target
    waiting.focus({preventScroll:true})
    searchResults.observe($('#results'),{childList:true,subtree:true})
    focusResults()
  })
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
    pending=modal && origin
    if (!window.frameBack?.()) return false
    if (!modal || !origin) select(nav())
    else if (pending?.el?.isConnected) restore()
    return true
  }
  function move(key, current) {
    const horizontal = /Left|Right/.test(key)
    const sign = /Left|Up/.test(key) ? -1 : 1
    const root = $('#subMenu:not([hidden]),#episodePicker:not([hidden]),.stage .device:not([hidden]),#voiceList:not([hidden])') ||
      $('dialog[open]') || current.closest('.filters details[open]') || document
    const plot=!horizontal && root.scrollHeight>root.clientHeight && root.querySelector('.description>h3+p')
    if (plot) {
      plot.tabIndex=0
      if (current===plot) {
        const bounds=plot.getBoundingClientRect()
        const remaining=sign>0 ? bounds.bottom-innerHeight : -bounds.top
        if (remaining>1) {
          root.scrollBy(0,sign*Math.min(remaining,innerHeight*.72))
          return
        }
      }
    }
    const items = [...root.querySelectorAll('button:enabled,summary,input:enabled,select:enabled,a[href],[tabindex]')]
      .filter(el => el.tabIndex>=0 && visible(el))
    if (!items.includes(current)) return select(root===document ? nav() : items[0])
    if (key==='ArrowUp' && current.closest('.myTabs')) return select($('[data-mine=sources]'))
    if (key==='ArrowDown' && current.matches('[data-mine=sources][aria-pressed=true]')) return select($('.kpRelay summary'))
    if (key==='ArrowDown' && current.matches('.kpRelay:not([open]) summary')) return select($('#sourceConnect:not([hidden]),#sourceLogout:not([hidden])'))
    if (key==='ArrowDown' && current.matches('.kpRelay[open] summary')) return select($('.kpRelay button[type=submit]'))
    if (current.matches('header button') && key==='ArrowDown') {
      const first=$('.hero .primary,.filters summary,.myTabs [aria-pressed=true],main input[type=search]')
      if (first) return select(first)
    }
    if (key==='ArrowUp' && current.matches('.filters summary,.myTitle button')) return select(nav())
    if (key==='ArrowUp' && current.matches(searchField)) return select(nav())
    if (key==='ArrowDown' && current.matches('.filters summary,.extraToggle') && root===document)
      return select($('.catalogExtras:not([hidden]) select,#catalogGrid .card'))
    if (key==='ArrowUp' && current.closest('.hero')) return select(nav())
    if (current.matches('video')) return select($(key==='ArrowUp'?'#toCard':'#p-play') || $('#p-play'))
    if (current.closest('.transport') && key==='ArrowDown') return select($('.nextEpisode,.previousEpisode') || $('.timeline input'))
    if (current.closest('.tvEpisodes') && !horizontal) return select($(sign>0?'.timeline input':'#p-play'))
    if (current.closest('.timeline') && !horizontal) return select(sign>0 ? ($('#quality:enabled') || $('.bottom button:enabled')) : $('.tvEpisodes button') || $('#p-play'))
    if (current.closest('.bottom') && key==='ArrowUp') return select($('.timeline input'))
    const a=current.getBoundingClientRect()
    let best, score=Infinity
    for (const el of items) {
      if (el===current || el.matches('video,.description>h3+p')) continue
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
    if (plot && current!==plot) {
      // Wide text blocks would lose the spatial-distance comparison to a narrow button below.
      const bounds=plot.getBoundingClientRect(), next=best?.getBoundingClientRect()
      const crossing=sign>0 ? a.bottom<=bounds.top && (!next || next.top>=bounds.bottom)
        : a.top>=bounds.bottom && (!next || next.bottom<=bounds.top)
      if (crossing && (bounds.bottom>innerHeight || bounds.top<0 || !best)) {
        plot.focus({preventScroll:true})
        plot.scrollIntoView({block:sign>0?'start':'end',behavior:'instant'})
        return
      }
    }
    select(best)
  }
  window.addEventListener('keydown', e => {
    const key=keys[e.keyCode] || e.key
    let current=document.activeElement
    const video=$('.stage video')
    const consume=()=>{ e.preventDefault(); e.stopImmediatePropagation() }
    if (e.isComposing) return
    stopWaiting()
    pending=null
    if (['Back','Escape','BrowserBack','MediaStop'].includes(key)) {
      if (e.repeat || back()) consume()
      return
    }
    if (current.matches('input:not([type=range]):not([type=checkbox]),textarea,select') && !/ArrowUp|ArrowDown/.test(key)) return
    if (video) {
      const recover=$('.recoverVideo:not([hidden]) button:enabled')
      if(recover && key==='Enter' && (current===video || $('.stage.idle'))){
        consume(); if(!e.repeat)recover.click(); return
      }
      if ($('.stage.idle') && current!==video) {
        video.focus({preventScroll:true})
        current=video
      }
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
