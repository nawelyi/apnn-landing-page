import { cents, dollars } from './pricing.js?v=term-1'

// One private editing session, then a fixed price for the customer to sign.
// Neither credential nor edit token goes in the order or browser storage.
export function feeControl($,context,redraw){
  let edit,approval,amount,pending=false,timer
  const message=(text,bad=false)=>{
    $('feeMessage').textContent=text
    $('feeMessage').dataset.error=String(bad)
  }
  function clear(){
    clearTimeout(timer)
    edit=approval=amount=undefined
    $('staffPassword').value=$('fee').value=''
    $('feeEdit').hidden=$('resetFee').hidden=true
    $('feeUnlock').hidden=false
    $('staffFee').open=false
    message('')
  }
  const expired=()=>Boolean((edit||approval)&&Date.now()>=Date.parse((edit||approval).expires))
  async function request(data){
    const {api}=context()
    const res=await fetch(api.api+'/functions/v1/apnn-square/onboarding',{
      method:'POST',headers:{apikey:api.key,'Content-Type':'application/json'},
      body:JSON.stringify(data),redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(12000)
    })
    if(!res.ok)throw Error(res.status===429?'Too many attempts. Please try again later.':
      res.status===403?'Staff password not accepted.':'Cannot verify this fee. Restore the standard fee and try again.')
    const result=await res.json()
    if(!result.id || !(Date.parse(result.expires)>Date.now()))throw Error()
    clearTimeout(timer)
    timer=setTimeout(()=>{
      $('staffFee').open=true
      message('Approval expired. Restore the standard fee and apply again before payment.',true)
      redraw(false)
    },Date.parse(result.expires)-Date.now()+50)
    return result
  }
  const read=()=>{
    const fee=cents($('fee').value.trim())
    return fee!==null && fee>=100 && fee<=context().max ? fee : null
  }
  async function apply(){
    const {email,shop,category,version,max,busy,live}=context()
    if(!live || pending || busy || approval)return
    const num=read()
    if(edit && num===null)return
    if(!edit && !$('staffPassword').value)return message('Enter your staff password.',true)
    pending=true
    $('fee').readOnly=true
    redraw(false)
    try{
      if(!edit){
        const unlock=request({action:'unlock',email,shop,category,version,password:$('staffPassword').value})
        $('staffPassword').value=''
        edit=await unlock
        $('feeUnlock').hidden=true
        $('feeEdit').hidden=$('resetFee').hidden=false
        $('fee').value=(max/100).toFixed(2)
        $('fee').select()
        message('Enter $1.00 to '+dollars(max)+'. Confirm before handing the screen back.')
      }else{
        const fixed=await request({action:'confirm',token:edit.id,amount:num})
        if(fixed.amount!==num)throw Error()
        approval=fixed
        edit=undefined
        amount=num
        $('feeEdit').hidden=true
        message('Approved onboarding fee · '+dollars(num)+'. Review and sign within 30 minutes.')
      }
    }catch(e){message(e.message?.startsWith('Staff ')||e.message?.startsWith('Too many')?e.message:'Could not verify this fee. Restore the standard fee or try again.',true)}
    finally{
      pending=false
      $('fee').readOnly=false
      redraw(!!(approval||edit))
    }
  }
  $('applyFee').onclick=$('confirmFee').onclick=apply
  $('fee').oninput=()=>{
    const next=read()
    $('confirmFee').disabled=next===null
    if(next!==null)amount=next
    message(next===null?'Enter $1.00 to '+dollars(context().max)+'. The last valid total is shown.':'Updated total · '+dollars(context().total)+'. Confirm this fee to continue.',next===null)
    redraw(false)
  }
  $('resetFee').onclick=()=>{
    if(pending||context().busy)return
    clear()
    $('confirmFee').disabled=false
    redraw(true)
  }
  $('staffFee').onkeydown=e=>{
    if(e.key==='Enter'&&e.target.matches('input')){e.preventDefault();void apply()}
  }
  return {clear,get pending(){return pending},get amount(){return amount},get id(){return approval?.id},
    blocked:()=>pending||!!edit||expired(),editing:()=>!!edit}
}
