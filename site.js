const openMenu = document.querySelector('#open')
const nav = document.querySelector('#nav')
function showMenu(value) {
  nav.classList.toggle('open',value)
  openMenu.setAttribute('aria-expanded',String(value))
}
openMenu.onclick=()=>showMenu(!nav.classList.contains('open'))
nav.onclick=()=>showMenu(false)
document.addEventListener('keydown',e=>{if(e.key==='Escape' && nav.classList.contains('open')){showMenu(false);openMenu.focus()}})
const captions={
  guide:'Find city offices, local history and useful resources in one place.',
  news:'Browse the newsstand and choose a source to follow a story.',
  business:'Choose a category to find businesses that provide the services you need.',
  weather:'Check the local forecast, then open radar and traffic resources. This is a sample screen.',
  jobs:'Browse openings by industry, from education to automotive services.',
  crawfish:'Filter by community and compare live and boiled prices when participating markets report them.',
  outdoors:'Find local parks, facilities and recreation programs.'
}
const tabs=document.querySelectorAll('[data-screen]')
tabs.forEach(btn=>btn.onclick=()=>{
  const key=btn.dataset.screen
  const label=btn.lastChild.textContent.trim()
  tabs.forEach(tab=>tab.setAttribute('aria-pressed',String(btn===tab)))
  const image=document.querySelector('#shot')
  image.src='assets/screens/'+key+'.jpg'
  image.alt=label+' · Open full screen'
  document.querySelector('#full').href=document.querySelector('#zoom').href=image.src
  document.querySelector('#topic').textContent=label
  document.querySelector('#caption').textContent=captions[key]
  if(matchMedia('(max-width:730px)').matches)btn.parentNode.scrollLeft=btn.offsetLeft-btn.parentNode.offsetLeft-10
})
function reveal(){const el=document.getElementById(location.hash.slice(1));if(el?.tagName==='DETAILS')el.open=true}
addEventListener('hashchange',reveal);reveal()
