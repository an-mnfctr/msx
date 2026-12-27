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
    // Measure before changing focus. Do not start a scroll for a fully visible tile.
    if (el.matches('main .line .card')) {
      const rect=el.getBoundingClientRect(), margin=innerWidth*.015
      if(rect.left>=innerWidth*.09-1 && rect.right<=innerWidth-margin &&
         rect.top>=margin && rect.bottom<=innerHeight-margin){
        el.focus({preventScroll:true})
        return
      }
    }
    el.focus({preventScroll:true})
    if (inRail(el)) return
    el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
  }
  const nav = () => $('nav .active') || $('nav button')
  const main = $('main')
  const inRail = el => Boolean(el.closest('header'))
  $('nav [data-tab="0"]').after($('nav [data-tab="4"]'))
  const railItems = [...document.querySelectorAll('header button')]
  const paths = {
    globe:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM2 12h20M12 2c-5.5 5.5-5.5 14.5 0 20 5.5-5.5 5.5-14.5 0-20Z',
    spacebar:'M3 9v6h18V9',
    erase:'M2 12l6-8h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8ZM11 9l6 6m0-6-6 6',
    0:'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
    1:'M3 10h18v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Zm0 0L2 6l18-4 1 4Zm4-5 3 3m3-4 3 3',
    2:'M5 4h14q3 0 3 3v9q0 3-3 3H5q-3 0-3-3V7q0-3 3-3ZM8 22h8',
    3:'M6 4Q6 2 8 2h8q2 0 2 2v17l-6-4-6 4Z',
    4:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
    5:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9 10v1m6-1v1m-6 4q3 3 6 0',
    6:'M5 6h14a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3ZM8 2l4 4 4-4m-6 8 5 3.5-5 3.5Z',
    user:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21q0-6 8-6t8 6Z',
    info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 0v5m0-10v.5',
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
  let keyboard, outdated, waiting
  const searchResults=new MutationObserver(focusResults)
  function enterContent(){
    if(keyboard?.input.isConnected)return keyboard.focus()
    select($('.hero .primary,.filters summary,[data-mine][aria-pressed=true]') || $('main button'))
  }
  function moveRail(key,el){
    if(key==='ArrowRight')return enterContent()
    if(key==='ArrowLeft')return
    select(railItems[railItems.indexOf(el)+(key==='ArrowDown'?1:-1)])
  }
  function decorate(){
    const input=main.querySelector('input[type=search]')
    if(input!==keyboard?.input){
      stopWaiting()
      outdated=null
      keyboard=input?createKeyboard(input):null
      if(keyboard&&!$('dialog[open]'))keyboard.focus()
    }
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
    for(const summary of main.querySelectorAll('.filters summary:not([aria-label])')){
      const label=summary.textContent
      summary.setAttribute('aria-label',label)
      summary.textContent=label.replace(/^.+? · /,'').replace(/^По умолчанию$/,'Сортировка')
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
    if (!target) return select($('[data-mine][aria-pressed=true],.hero .primary') || nav())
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
    if (!el || el.closest('.tvKeyboard') || $('dialog[open]')) return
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

  // Only the search page uses the built-in layout. Login fields keep the native IME.
  function createKeyboard(input) {
    const layouts={
      ru:['ЙЦУКЕНГШЩЗХЪ','ФЫВАПРОЛДЖЭ','ЯЧСМИТЬБЮЁ'],
      en:['QWERTYUIOP','ASDFGHJKL','ZXCVBNM'],
      digits:['1234567890','-.:,?!+&','()/#№@']
    }
    let lang='ru', numbers=false, last, column, rows=[]
    const box=document.createElement('section')
    box.className='tvKeyboard'
    box.setAttribute('aria-label','Поиск')
    box.innerHTML='<div class="tvQuery">'+icon(4)+'<span></span></div><div class="tvKeys" role="group" aria-label="Экранная клавиатура"></div>'
    const query=box.querySelector('.tvQuery span'), pad=box.lastChild
    input.before(box)
    function showText(){
      query.textContent=input.value || 'Фильм, сериал или шоу'
      query.parentElement.classList.toggle('filled',!!input.value)
      if(input.value.length>22)query.scrollLeft=query.scrollWidth
    }
    function edit(value){
      if(value===input.value||value.length>120)return
      input.value=value
      input.dispatchEvent(new Event('input',{bubbles:true}))
    }
    function focus(key=last){
      if(!key?.isConnected)return
      if(window.scrollY)window.scrollTo(0,0)
      key.focus({preventScroll:true})
    }
    function draw(action){
      rows=[]
      pad.replaceChildren()
      function line(){
        const row=document.createElement('div')
        row.className='tvKeyRow'
        pad.append(row)
        rows.push([])
        return row
      }
      function add(row,key,label,symbol,text){
        const button=document.createElement('button')
        button.type='button'
        button.dataset.key=key
        button.setAttribute('aria-label',label)
        if(symbol)button.innerHTML=icon(symbol)
        if(text)button.append(document.createTextNode(text))
        row.append(button)
        rows[rows.length-1].push(button)
        return button
      }
      for(const chars of layouts[numbers?'digits':lang]){
        const row=line()
        for(const letter of chars)add(row,letter,letter,null,letter)
      }
      const controls=line()
      controls.classList.add('tvKeyActions')
      const ru=lang==='ru'
      add(controls,'lang',ru?'Английская раскладка':'Русская раскладка','globe',ru?'EN':'РУ')
      add(controls,'digits',numbers?'Буквы':'Цифры и знаки',null,numbers?(ru?'АБВ':'ABC'):'123')
      add(controls,'space','Пробел','spacebar','Пробел')
      add(controls,'erase','Удалить символ','erase')
      add(controls,'clear','Очистить запрос',null,'Очистить')
      last=action?pad.querySelector('[data-key="'+action+'"]'):rows[0][0]
      column=null
      if(action)focus()
    }
    function type(key){
      if(key==='lang'){lang=lang==='ru'?'en':'ru';numbers=false;draw(key);return}
      if(key==='digits'){numbers=!numbers;draw(key);return}
      if(key==='clear')return edit('')
      if(key==='erase')return edit(Array.from(input.value).slice(0,-1).join(''))
      if(key==='space'||key===' '){
        if(input.value&&!input.value.endsWith(' '))edit(input.value+' ')
        return
      }
      edit(input.value+key.toLowerCase())
    }
    pad.addEventListener('focusin',e=>{last=e.target})
    pad.onclick=e=>{
      const button=e.target.closest('button')
      if(!button)return
      column=null
      focus(button)
      type(button.dataset.key)
    }
    input.addEventListener('input',()=>{
      showText()
      stopWaiting()
      outdated=$('#primaryResults')
      if(!pad.contains(document.activeElement))focus()
    })
    // Choosing or deleting a recent search may replace its focused button.
    main.querySelector('.searchTools').addEventListener('click',()=>focus())
    draw()
    showText()
    function toResults(){
      const chip=$('.searchTools span button')
      if(!input.value.trim() && chip)return select(chip)
      waiting=last
      searchResults.observe($('#results'),{childList:true,subtree:true})
      focusResults()
    }
    function move(current,key){
      const i=rows.findIndex(r=>r.includes(current))
      if(i<0)return false
      const row=rows[i],j=row.indexOf(current)
      if(key==='ArrowLeft'||key==='ArrowRight'){
        column=null
        const next=row[j+(key==='ArrowLeft'?-1:1)]
        if(next)focus(next)
        else if(key==='ArrowLeft')select(nav())
      }else if(key==='ArrowUp'&&!i)select(nav())
      else if(key==='ArrowDown'&&i===rows.length-1)toResults()
      else{
        const next=rows[i+(key==='ArrowUp'?-1:1)]
        // Rows are centred. Keep a column across the shorter rows without measuring the grid.
        const width=r=>r===rows[rows.length-1]?r.length:rows[0].length
        if(column==null)column=(j+.5-row.length/2)/width(row)
        const target=Math.floor(next.length/2+column*width(next))
        focus(next[Math.max(0,Math.min(next.length-1,target))])
      }
      return true
    }
    function physical(e){
      if(e.altKey||e.ctrlKey||e.metaKey||!pad.contains(document.activeElement))return false
      if(e.key==='Backspace')type('erase')
      else if(e.key==='Delete')type('clear')
      else if(e.key===' '||/^[а-яёa-z0-9.,!?:+&@()#№/\-]$/i.test(e.key))type(e.key)
      else return false
      return true
    }
    return {input,focus,move,physical}
  }
  function stopWaiting(){
    searchResults.disconnect()
    waiting=null
  }
  function focusResults(){
    if(!waiting?.isConnected || waiting!==document.activeElement)return stopWaiting()
    const primary=$('#primaryResults')
    if(!primary||primary===outdated)return
    const target=primary.querySelector('.card') || $('.searchTools button') ||
      (!primary.hasAttribute('data-pending') && $('#results>button:not([hidden]):enabled,#reference button'))
    if(!target)return
    stopWaiting()
    select(target)
  }
  function back() {
    if (!document.querySelector('dialog[open]') && inRail(document.activeElement)) { enterContent(); return true }
    if (keyboard && document.activeElement.closest('#results,.searchTools')) {keyboard.focus();return true}
    if ($('#episodePicker:not([hidden])')) { $('#p-episodes').click(); return true }
    const menu = $('#subMenu:not([hidden])')
    if (menu) { $('.stage [aria-expanded=true][aria-controls=subMenu]')?.click(); return true }
    if ($('.stage .device:not([hidden])')) { $('#p-gear').click(); select($('#p-gear')); return true }
    const cancel=$('.tvEpisodes .cancelEpisode:not([hidden])')
    if(cancel){cancel.click();return true}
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
  // The next poster is a sibling, including in the wrapped Continue Watching row.
  // Keep the movement independent of the total number of buttons on the page.
  function moveAcross(current,left){
    const episode=current.classList.contains('episode')
    const tile=current.parentElement.classList.contains('resumeTile')?current.parentElement:current
    const row=tile.parentElement
    if(!row.matches('main .line,.episodes'))return false
    const step=left?'previousElementSibling':'nextElementSibling'
    let next=tile[step]
    while(next?.hidden)next=next[step]
    if(!next || (row.classList.contains('grid') && next.offsetTop!==tile.offsetTop)){
      if(left && !episode)select(nav())
      return true
    }
    const target=next.matches('.card,.episode')?next:next.querySelector('.card')
    if(!target)return false
    if(episode){
      const bounds=row.getBoundingClientRect(), rect=target.getBoundingClientRect()
      const margin=rect.width*.065
      if(rect.left>=bounds.left+margin && rect.right<=bounds.right-margin)
        target.focus({preventScroll:true})
      else select(target)
    }else select(target)
    return true
  }
  function moveCatalog(key,current,horizontal,sign){
    const filters=current.closest('.filters')
    if(filters){
      if(current.closest('details[open]'))return false
      if(horizontal){
        const controls=[...filters.querySelectorAll('summary,.extraToggle')]
        const next=controls[controls.indexOf(current)+sign]
        if(next)select(next)
        else if(sign<0)select(nav())
      }else if(sign<0)select(nav())
      else select($('.catalogExtras:not([hidden]) select,#catalogGrid .card'))
      return true
    }
    const search=current.matches('#primaryResults .grid > .card')
    if(horizontal || (!search && !current.matches('#catalogGrid .grid > .card')))return false
    const grid=current.parentElement
    const step=sign<0?'previousElementSibling':'nextElementSibling'
    let next=current[step]
    const columns=getComputedStyle(grid).gridTemplateColumns.split(' ').length
    for(let i=1;next && i<columns;i++)next=next[step]
    if(next)select(next)
    else if(sign<0 && search){
      const filter=$('.searchFilters:not([hidden]) [data-provider][aria-pressed=true],.searchFilters:not([hidden]) .sortSearch:not([hidden])')
      const target=filter || $('.searchTools button')
      if(target)select(target)
      else keyboard.focus()
    }
    else if(sign<0)select($('.catalogExtras:not([hidden]) button[type=submit]')||$('.filters summary'))
    else if(grid.lastElementChild.offsetTop>current.offsetTop)select(grid.lastElementChild)
    else if(search)select($('#results>button:not([hidden]):enabled,#reference button:enabled'))
    else select($('#more:not([hidden]):enabled'))
    return true
  }
  function move(key, current) {
    if (inRail(current)) return moveRail(key,current)
    const horizontal = /Left|Right/.test(key)
    const sign = /Left|Up/.test(key) ? -1 : 1
    if(moveCatalog(key,current,horizontal,sign))return
    if(keyboard && !current.closest('dialog')){
      if(keyboard.move(current,key))return
      if(key==='ArrowDown' && current.closest('.searchTools,.searchFilters') && $('#primaryResults .card'))
        return select($('#primaryResults .card'))
      if(key==='ArrowUp'){
        if(current.closest('.searchTools'))return keyboard.focus()
        if(current.closest('.searchFilters'))return $('.searchTools button')?select($('.searchTools button')):keyboard.focus()
      }
    }
    // Common remote paths avoid scanning the full document.
    if (current.closest('.hero')) {
      if (key==='ArrowUp' || (key==='ArrowLeft' && current.matches('.primary'))) return select(nav())
      if (horizontal) {
        const adjacent=sign<0?current.previousElementSibling:current.nextElementSibling
        if(adjacent?.matches('button:enabled:not([hidden])')) return select(adjacent)
      }
    }
    const tile=current.closest('.resumeTile')
    // Each shelf consists of equal-width cards. Match the horizontal
    // position on the adjacent shelf, including its own scroll offset.
    const shelf=current.closest('main:not(.page) .line:not(.grid)')
    if (!horizontal && (shelf || current.closest('.hero'))) {
      const shelves=[...main.querySelectorAll('.line:not(.grid)')]
      let index=shelf ? shelves.indexOf(shelf)+sign : 0
      for(;index>=0 && index<shelves.length;index+=sign){
        const row=shelves[index], first=row.firstElementChild
        if(!first || !first.offsetWidth)continue
        const rect=current.getBoundingClientRect(), start=first.getBoundingClientRect()
        const stride=first.nextElementSibling?.offsetLeft-first.offsetLeft
        const column=stride>0 ? Math.round((rect.left+rect.width/2-start.left-start.width/2)/stride) : 0
        const target=row.children[Math.max(0,Math.min(row.children.length-1,column))]
        const card=target.matches('.card') ? target : target.querySelector('.card')
        if(card && visible(card))return select(card)
        break
      }
      if(index<0 && $('.hero .primary'))return select($('.hero .primary'))
      if(index>=shelves.length && shelf)return
    }
    if (current.matches('main .card')) {
      const row=current.closest('.line')
      if(row?.classList.contains('grid') && !horizontal){
        // CSS grid has a fixed number of columns at each breakpoint.
        const columns=getComputedStyle(row).gridTemplateColumns.split(' ').length
        const step=sign<0?'previousElementSibling':'nextElementSibling'
        let next=tile||current
        for(let i=0;next && i<columns;i++)next=next[step]
        const target=next?.matches('.card')?next:next?.querySelector('.card')
        if(target && visible(target))return select(target)
      }
    }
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
    const scope = horizontal && current.closest('.episodes,.seasons,.transport,.bottom,.myTabs') && !current.closest('.transport')
      ? current.closest('.episodes,.seasons,.bottom,.myTabs') : root
    const items = [...scope.querySelectorAll('button:enabled,summary,input:enabled,select:enabled,a[href],[tabindex]')]
      .filter(el => el.tabIndex>=0 && visible(el) && !inRail(el))
    if (!items.includes(current)) return select(root===document ? nav() : items[0])
    if (key==='ArrowUp' && current.closest('.myTabs')) return select($('[data-mine=sources]'))
    if (key==='ArrowDown' && current.matches('[data-mine=sources][aria-pressed=true]')) return select($('.kpRelay summary'))
    if (key==='ArrowDown' && current.matches('.kpRelay:not([open]) summary')) return select($('#sourceConnect:not([hidden]),#sourceLogout:not([hidden])'))
    if (key==='ArrowDown' && current.matches('.kpRelay[open] summary')) return select($('.kpRelay button[type=submit]'))
    if (key==='ArrowUp' && current.matches('.filters summary,.myTitle button')) return select(nav())
    if (key==='ArrowUp' && current.closest('.hero')) return select(nav())
    if (current.matches('video')) return select($(key==='ArrowUp'?'#toCard':'#p-play') || $('#p-play'))
    if (current.closest('.transport') && key==='ArrowDown') return select($('.timeline input'))
    if (current.closest('.transport') && key==='ArrowUp') return select($('#toCard') || $('#p-episodes') || $('#close'))
    if (current.matches('.nextEpisode') && key==='ArrowUp' && $('.cancelEpisode:not([hidden])')) return select($('.cancelEpisode'))
    if (current.matches('.cancelEpisode') && key==='ArrowDown') return select($('.nextEpisode'))
    if (current.closest('.tvEpisodes') && key==='ArrowUp') return select($('#p-episodes') || $('#close'))
    if (current.closest('.tvEpisodes') && !horizontal) return select($(sign>0?'.timeline input':'#p-play'))
    if (current.closest('.timeline') && !horizontal) return select(sign>0 ? ($('#quality:enabled') || $('.bottom button:enabled')) : $('#p-play'))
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
    if (!best && key==='ArrowLeft' && root===document) return select(nav())
    select(best)
  }
  window.addEventListener('keydown', e => {
    const key=keys[e.keyCode] || e.key
    let current=document.activeElement
    const consume=()=>{ e.preventDefault(); e.stopImmediatePropagation() }
    if (e.isComposing) return
    stopWaiting()
    pending=null
    if ((key==='ArrowLeft'||key==='ArrowRight') && current.matches('.card,.episode') &&
        moveAcross(current,key==='ArrowLeft')) { consume(); return }
    if (['Back','Escape','BrowserBack','MediaStop'].includes(key)) {
      if (e.repeat || back()) consume()
      return
    }
    if(keyboard?.physical(e)){consume();return}
    if (current.matches('input:not([type=range]):not([type=checkbox]),textarea,select') && !/ArrowUp|ArrowDown/.test(key)) return
    const video=$('.stage video')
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
