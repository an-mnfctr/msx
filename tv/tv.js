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
  const main = $('main')
  const inRail = el => Boolean(el.closest('header'))
  const railItems = [...document.querySelectorAll('header button')]
  const paths = {
    0:'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
    1:'M3 10h18v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Zm0 0L2 6l18-4 1 4Zm4-5 3 3m3-4 3 3',
    2:'M5 4h14q3 0 3 3v9q0 3-3 3H5q-3 0-3-3V7q0-3 3-3ZM8 22h8',
    3:'M6 4Q6 2 8 2h8q2 0 2 2v17l-6-4-6 4Z',
    4:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
    5:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9 10v1m6-1v1m-6 4q3 3 6 0',
    6:'M5 6h14a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3ZM8 2l4 4 4-4m-6 8 5 3.5-5 3.5Z',
    user:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21q0-6 8-6t8 6Z',
    info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 0v5m0-10v.5',
    download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
    quality:'M4 4h16q2 0 2 2v11q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM6 15v-4l4 2 4-5 4 7Z',
    audio:'M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4',
    subs:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM6 11h2m4 0h6M6 15h6m4 0h2'
  }
  function icon(key) {
    if(key==='mark')return '<svg aria-hidden="true" viewBox="0 0 320 320"><path d="M99 40H26V113 M221 40H294V113 M26 207V280H99 M221 280H294V207" fill="none" stroke="currentColor" stroke-width="23" stroke-linejoin="round" stroke-linecap="round"/><path d="M120 95Q108 89 108 105V215Q108 231 122 225L220 169Q234 160 220 151Z" fill="currentColor"/></svg>'
    return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg>'
  }
  for(const btn of railItems){
    if(btn.id==='account')continue
    const name=btn.textContent
    btn.innerHTML=icon(btn.matches('.logo')?'mark':btn.dataset.tab)+'<span></span>'
    btn.lastElementChild.textContent=name
  }
  // The account label is refreshed in-place by the web renderer.
  const profile=document.createElement('div')
  profile.className='profile'
  $('#account').before(profile)
  profile.innerHTML=icon('user')
  profile.append($('#account'))
  function enterContent(){
    select($('.hero .primary,.filters summary,[data-mine][aria-pressed=true],main input[type=search]') || $('main button'))
  }
  function moveRail(key,el){
    if(key==='ArrowRight')return enterContent()
    if(key==='ArrowLeft')return
    select(railItems[railItems.indexOf(el)+(key==='ArrowDown'?1:-1)])
  }
  function feature(card){
    const target=$('.feature')
    if(!target||!card)return
    const src=card.querySelector('img')?.src
    const img=target.querySelector('img')
    if(src&&img.src!==src)img.src=src
    img.hidden=!src
    target.querySelector('strong').textContent=card.querySelector('span').textContent
    target.querySelector('small').textContent=card.dataset.summary
    target.querySelector('p').textContent=card.dataset.plot
  }
  main.addEventListener('focusin',event=>{
    if(event.target.matches('#catalogGrid .card'))feature(event.target)
  })
  function decorate(){
    const hero=$('.hero')
    if(hero&&!hero.querySelector('.tvInfo')){
      const detail=hero.querySelector('.detail')
      detail.setAttribute('aria-label',detail.textContent.trim())
      detail.classList.add('tvInfo')
      detail.innerHTML=icon('info')
      const meta=hero.querySelector('.meta')
      const action=hero.querySelector('.primary')
      const label=document.createElement('span')
      label.textContent=action.textContent.replace(/^▶\s*/,'')
      action.replaceChildren(label)
      const parts=meta.textContent.split(/\s*·\s*/).filter(Boolean)
      const unit=parts.filter(s=>/^(Сезон|Серия)\s+\d+/.test(s))
      meta.replaceChildren()
      for(const value of parts){
        if(unit.includes(value))continue
        const part=document.createElement('span')
        part.textContent=value
        meta.append(part)
      }
      if(unit.length){
        const episode=document.createElement('small')
        episode.textContent=unit.join(', ').replace(', Серия',', серия')
        label.append(episode)
      }
      hero.querySelector('h1').classList.toggle('long',hero.querySelector('h1').textContent.length>16)
    }
    const grid=$('#catalogGrid')
    if(grid&&!$('.feature')&&grid.querySelector('.card')){
      const lead=document.createElement('div')
      lead.className='feature'
      lead.setAttribute('aria-hidden','true')
      lead.innerHTML='<img alt=""><strong></strong><small></small><p></p>'
      grid.before(lead)
      for(const summary of main.querySelectorAll('.filters summary')){
        const label=summary.textContent
        summary.setAttribute('aria-label',label)
        summary.textContent=label.replace(/^.+? · /,'').replace(/^По умолчанию$/,'Сортировка')
      }
      feature(grid.querySelector('.card'))
    }
  }
  main.addEventListener('frameRendered',()=>{
    decorate()
    if(!document.querySelector('dialog[open]') && (inRail(document.activeElement)||document.activeElement===document.body))enterContent()
  })
  new MutationObserver(decorate).observe(main,{childList:true})
  decorate()
  if($('.hero'))enterContent()
  else select(nav())
  function styleDialog(){
    const desc=$('.description')
    if(desc&&!desc.classList.contains('tvSheet')){
      desc.classList.add('tvSheet')
      const heading=desc.querySelector('h2')
      heading.classList.toggle('long',heading.textContent.length>16)
      const plot=desc.querySelector(':scope > h3 + p')
      if(plot&&plot.textContent){
        const preview=document.createElement('div')
        preview.className='synopsis'
        preview.setAttribute('aria-hidden','true')
        preview.textContent=plot.textContent
        desc.querySelector('.actions').before(preview)
      }
      const download=desc.querySelector('[data-act=download]')
      if(download){
        download.setAttribute('aria-label','Скачать')
        download.innerHTML=icon('download')
      }
    }
    const film=$('.stage .film')
    if(film&&!film.querySelector('.nowPlaying')){
      const name=film.querySelector('strong')
      const title=document.createElement('div')
      title.className='nowPlaying'
      title.append(name,name.nextSibling||'')
      film.append(title)
      for (const track of document.querySelectorAll('.stage .trackPick')){
        track.setAttribute('aria-label',track.dataset.label)
        track.insertAdjacentHTML('afterbegin',icon(track.id))
      }
    }
  }
  new MutationObserver(styleDialog).observe($('#body'),{childList:true})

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
    if (!document.querySelector('dialog[open]') && inRail(document.activeElement)) { enterContent(); return true }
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
    if (!modal && $('.hero')) enterContent()
    else if (!modal || !origin) select(nav())
    else if (pending?.el?.isConnected) restore()
    return true
  }
  function move(key, current) {
    if (inRail(current)) return moveRail(key,current)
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
      .filter(el => el.tabIndex>=0 && visible(el) && !inRail(el))
    if (!items.includes(current)) return select(root===document ? nav() : items[0])
    if (key==='ArrowUp' && current.closest('.myTabs')) return select($('[data-mine=sources]'))
    if (key==='ArrowDown' && current.matches('[data-mine=sources][aria-pressed=true]')) return select($('.kpRelay summary'))
    if (key==='ArrowDown' && current.matches('.kpRelay:not([open]) summary')) return select($('#sourceConnect:not([hidden]),#sourceLogout:not([hidden])'))
    if (key==='ArrowDown' && current.matches('.kpRelay[open] summary')) return select($('.kpRelay button[type=submit]'))
    if (key==='ArrowUp' && current.matches('.filters summary,.myTitle button')) return select(nav())
    if (key==='ArrowUp' && current.matches(searchField)) return select(nav())
    if (key==='ArrowDown' && current.matches('.filters summary,.extraToggle') && root===document)
      return select($('.catalogExtras:not([hidden]) select,#catalogGrid .card'))
    if (key==='ArrowUp' && current.closest('.hero')) return select(nav())
    if (current.matches('video')) return select($(key==='ArrowUp'?'#toCard':'#p-play') || $('#p-play'))
    if (current.closest('.transport') && key==='ArrowDown') return select($('.timeline input'))
    if (current.closest('.transport') && key==='ArrowUp') return select($('#toCard') || $('#p-episodes') || $('#close'))
    if (current.closest('.tvEpisodes') && key==='ArrowUp') return select($('#p-episodes') || $('#close'))
    if (current.closest('.tvEpisodes') && !horizontal) return select($(sign>0?'.timeline input':'#p-play'))
    if (current.closest('.timeline') && !horizontal) return select(sign>0 ? ($('#quality:enabled') || $('.bottom button:enabled')) : $('#p-play'))
    if (current.closest('.bottom') && key==='ArrowUp') return select($('.timeline input'))
    const tile=current.closest('.resumeTile')
    if(tile && current.matches('.card') && key==='ArrowUp' && tile.querySelector('.resumeRemove'))
      return select(tile.querySelector('.resumeRemove'))
    if(tile && current.matches('.resumeRemove') && key==='ArrowDown')return select(tile.querySelector('.card'))
    if(horizontal && current.matches('.resumeTile .card')){
      const row=[...current.closest('.line').querySelectorAll('.card')].filter(visible)
      const next=row[row.indexOf(current)+sign]
      if(next)return select(next)
      if(sign<0)return select(nav())
      return
    }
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
    if (!best && key==='ArrowLeft' && root===document) return select(nav())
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
