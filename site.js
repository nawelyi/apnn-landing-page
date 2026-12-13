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

// Preserve opt-in when a tester starts on the home page. Don't copy other
// parameters into a checkout URL or change the ordinary public QR code.
if (location.origin === 'https://ascensionparishnewsnow.net' &&
    window.top === window && location.search === '?pilot=sandbox') {
  for (const link of document.querySelectorAll('a[href="business/"]')) link.href='business/?pilot=sandbox'
  const notice=document.createElement('div')
  notice.className='pilot-notice'
  notice.textContent='Private listing test · Square Sandbox · No real charges'
  document.querySelector('#home').before(notice)
  document.querySelector('.sales .start img').remove()
  document.querySelector('.sales h3').textContent='Test a listing'
  document.querySelector('.sales p').textContent='Have your APNN invitation code ready. Use fictional business details and the test card provided at checkout.'
  document.querySelector('.sales li:last-child').textContent='Review your monthly plan and submit a test payment. Cancel anytime.'
}
