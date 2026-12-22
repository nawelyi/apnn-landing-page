// Allow an already signed-in editor to open the other newsroom. Never pass tokens or state.
const root = document.getElementById('root')
function linkNewsroom() {
  const label = root.querySelector('span.edition-name')
  if (!label || root.querySelector('form.login') || label.querySelector('a')) return
  const link = document.createElement('a')
  link.href = '/wcm/livingston/'
  link.textContent = 'Livingston ↗'
  link.title = 'Open the Livingston newsroom in a new tab'
  link.rel = 'noopener noreferrer'
  link.target = '_blank'
  link.style.cssText = 'margin-left:12px;color:var(--text);text-underline-offset:3px'
  label.append(link)
}
if (root) {
  new MutationObserver(linkNewsroom).observe(root, {childList:true,subtree:true})
  linkNewsroom()
}
