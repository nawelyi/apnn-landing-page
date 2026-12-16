let active
// Keep the poster local. YouTube is contacted only when someone presses Play.
for(const link of document.querySelectorAll('.film a[data-film]')){
  link.addEventListener('click',event=>{
    if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return
    event.preventDefault()
    if(active)active.player.replaceWith(active.link)
    const player=document.createElement('iframe')
    player.src='https://www.youtube-nocookie.com/embed/'+link.dataset.film+'?autoplay=1&playsinline=1&rel=0'
    player.title=link.getAttribute('aria-label')
    player.referrerPolicy='strict-origin-when-cross-origin'
    player.allow='autoplay; encrypted-media; picture-in-picture; fullscreen'
    player.allowFullscreen=true
    link.replaceWith(player)
    active={player,link}
    player.focus()
  })
}
