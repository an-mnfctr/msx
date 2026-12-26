// Frame Web – interface for desktop and mobile browsers.
;(()=>{
  const $=(s,root=document)=>root.querySelector(s)
  const all=(s,root=document)=>[...root.querySelectorAll(s)]
  const main=$('main'),nav=$('nav')
  const paths = {
    0:'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
    1:'M3 10h18v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Zm0 0L2 6l18-4 1 4Zm4-5 3 3m3-4 3 3',
    2:'M5 4h14q3 0 3 3v9q0 3-3 3H5q-3 0-3-3V7q0-3 3-3ZM8 22h8',
    3:'M6 4Q6 2 8 2h8q2 0 2 2v17l-6-4-6 4Z',
    4:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
    5:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9 10v1m6-1v1m-6 4q3 3 6 0',
    6:'M5 6h14a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3ZM8 2l4 4 4-4m-6 8 5 3.5-5 3.5Z',
    left:'M15.5 5l-7 7 7 7', right:'M8.5 5l7 7-7 7', more:'M5 12h.2M12 12h.2M19 12h.2',
    tune:'M3 7h3m4 0h11M3 17h11m4 0h3M6 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0m8 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    sort:'M8 4v16m-4-4 4 4 4-4M16 20V4m-4 4 4-4 4 4',
    list:'M4 5h16v6H4zM4 15h16M4 19h11',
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
  function tool(name,key){
    const button=document.createElement('button')
    button.setAttribute('aria-label',name)
    button.title=name
    button.innerHTML=icon(key)
    return button
  }
  function text(tag,content,cls){
    const el=document.createElement(tag)
    el.textContent=content
    if(cls)el.className=cls
    return el
  }
  $('.logo').insertAdjacentHTML('afterbegin',icon('mark'))
  for(const btn of all('nav button')){
    $('svg',btn).remove()
    btn.insertAdjacentHTML('afterbegin',icon(btn.dataset.tab))
  }
  const account=$('#account')
  const user=text('div','','person')
  account.before(user)
  user.innerHTML=icon('user')
  user.append(account)
  const more=tool('Мультики и шоу','more')
  more.className='other'
  user.before(more)
  const extra=text('div','','categories')
  extra.id='moreSections'
  more.setAttribute('aria-controls',extra.id)
  more.setAttribute('aria-expanded','false')
  for(const id of [5,6]){
    const target=$('nav [data-tab="'+id+'"]')
    const b=target.cloneNode(true)
    b.removeAttribute('data-tab')
    b.onclick=()=>target.click()
    extra.append(b)
  }
  more.after(extra)
  function expanded(on){
    extra.hidden=!on
    more.setAttribute('aria-expanded',String(on))
  }
  expanded(false)
  more.onclick=()=>expanded(extra.hidden)
  document.addEventListener('click',e=>{if(!more.contains(e.target))expanded(false)})
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!extra.hidden){e.preventDefault();e.stopPropagation();expanded(false);more.focus()}
  },true)
  function heroView(hero){
    hero.classList.add('presented')
    const meta=$('.meta',hero)
    const parts=meta.textContent.split(/\s*·\s*/).filter(Boolean)
    const units=parts.filter(s=>/^(Сезон|Серия)\s+\d+/.test(s))
    meta.replaceChildren()
    for(const s of parts){
      if(!units.includes(s))meta.append(text('span',s,/^(КП|IMDb) /.test(s)?'rank':''))
    }
    const play=$('.primary',hero),more=$('.detail',hero)
    const label=text('span',play.textContent.replace(/^▶\s*/,''))
    play.replaceChildren(label)
    if(units.length)label.append(text('small',units.join(', ').replace(', Серия',', серия')))
    more.setAttribute('aria-label',more.textContent.trim())
    more.replaceChildren(text('b','Подробнее'))
    more.insertAdjacentHTML('afterbegin',icon('info'))
    $('h1',hero).classList.toggle('long',$('h1',hero).textContent.length>16)
    const dots=$('.dots',hero)
    if(!dots)return
    const choices=all('[data-slide]',dots)
    if(choices.length<2){dots.hidden=true;return}
    const i=choices.findIndex(e=>e.classList.contains('on'))
    choices[i].setAttribute('aria-current','true')
    for(const dir of [-1,1]){
      const ctrl=tool(dir<0?'Предыдущая обложка':'Следующая обложка',dir<0?'left':'right')
      ctrl.onclick=()=>{
        choices[(i+dir+choices.length)%choices.length].click()
        queueMicrotask(()=>$('.hero .dots button:'+(dir<0?'first':'last')+'-child')?.focus({preventScroll:true}))
      }
      dir<0?dots.prepend(ctrl):dots.append(ctrl)
    }
  }
  function shelf(line){
    for(const source of all('source',line))source.media='not all'
    const heading=line.previousElementSibling
    if(!heading?.matches('h2'))return
    const scroll=text('div','','shelfNav')
    for(const dir of [-1,1]){
      const btn=tool(dir<0?'Назад по ленте':'Вперёд по ленте',dir<0?'left':'right')
      btn.onclick=()=>{
        const w=line.firstElementChild?.getBoundingClientRect().width+parseFloat(getComputedStyle(line).columnGap)
        if(w)line.scrollBy({left:dir*w*Math.max(1,Math.floor(line.clientWidth*.94/w)),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
      }
      scroll.append(btn)
    }
    const update=()=>{
      scroll.hidden=line.scrollWidth<=line.clientWidth+1
      scroll.firstChild.disabled=line.scrollLeft<=1
      scroll.lastChild.disabled=line.scrollWidth-line.scrollLeft<=line.clientWidth+1
    }
    heading.append(scroll)
    line.addEventListener('scroll',update,{passive:true})
    observer.observe(line)
    line.markArrows=update
    update()
  }
  const observer=new ResizeObserver(entries=>entries.forEach(e=>e.target.markArrows?.()))
  function paint(){
    const hero=$('.hero')
    if(hero&&!hero.classList.contains('presented'))heroView(hero)
    for(const line of all('main:not(.page) .line:not(.grid)'))if(!line.markArrows)shelf(line)
    const filters=$('.filters')
    if(filters&&!filters.classList.contains('ready')){
      filters.classList.add('ready')
      for(const field of all('summary',filters)){
        const original=field.textContent
        field.setAttribute('aria-label',original)
        field.textContent=original.replace(/^Жанр · /,'').replace(/^Сортировка · /,'')
        if(original.startsWith('Сортировка'))field.insertAdjacentHTML('afterbegin',icon('sort'))
      }
      const toggle=$('.extraToggle',filters)
      if(toggle){
        if(toggle.textContent==='Ещё фильтры')toggle.textContent='Фильтры'
        toggle.insertAdjacentHTML('afterbegin',icon('tune'))
      }
    }
    const field=$('main input[type=search]')
    if(field&&!$('.searchGlyph')){
      const glyph=text('span','','searchGlyph')
      glyph.innerHTML=icon(4)
      field.before(glyph)
    }
    const tabs=$('.myTabs')
    if(tabs&&!$('.myTabs svg')){
      for(const btn of all('button',tabs))btn.insertAdjacentHTML('afterbegin',icon(({favorites:3,history:'list',downloads:'download'})[btn.dataset.mine]))
    }
    const posterRows=all('#catalogGrid .card picture,#library .card picture')
    for(const picture of posterRows){
      const source=$('source',picture)
      if(source&&source.getAttribute('srcset')&&source.media!=='all')source.media='all'
    }
    for(const el of all('nav button')){
      if(el.classList.contains('active'))el.setAttribute('aria-current','page')
      else el.removeAttribute('aria-current')
    }
  }
  const mainUpdates=new MutationObserver(paint)
  mainUpdates.observe(main,{childList:true})
  main.addEventListener('frameRendered',paint)
  paint()
  function dialogView(){
    const box=$('.description')
    if(box&&!box.classList.contains('sheet')){
      box.classList.add('sheet')
      const head=$('h2',box)
      if(head.textContent.length>16)head.classList.add('long')
      const plot=$(':scope>h3+p',box)
      if(plot&&plot.textContent){
        const synopsis=text('div',plot.textContent,'synopsis')
        synopsis.setAttribute('aria-hidden','true')
        $('.actions',box).before(synopsis)
      }
      const save=$('[data-act=download]',box)
      if(save){save.setAttribute('aria-label','Скачать');save.title='Скачать';save.innerHTML=icon('download')}
      const list=$('.episodes',box)
      if(list){
        const rail=$('.seasons',box)
        $('strong',rail.parentNode).textContent='Серии'
        for(const btn of all('[data-season]',rail))btn.textContent=btn.getAttribute('aria-label')
      }
    }
    const stage=$('.stage')
    if(stage&&!stage.classList.contains('cinema')){
      stage.classList.add('cinema')
      const name=$('.film strong',stage),title=text('div','','playing')
      title.append(name,name.nextSibling||'')
      $('.film',stage).append(title)
      for(const track of all('.bottom .trackPick',stage)){
        track.insertAdjacentHTML('afterbegin',icon(track.id))
        track.title=track.dataset.label
      }
    }
  }
  new MutationObserver(dialogView).observe($('#body'),{childList:true})
})()
