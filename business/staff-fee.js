import { cents, dollars } from './pricing.js?v=term-1'

// One private editing session, then a fixed price for the customer to sign.
// Neither credential nor edit token goes in the order or browser storage.
export function feeControl($,context,redraw){
  let edit,approval,amount,monthly,pending=false,timer
  const message=(text,bad=false)=>{
    $('feeMessage').textContent=text
    $('feeMessage').dataset.error=String(bad)
  }
  function clear(){
    clearTimeout(timer)
    edit=approval=amount=monthly=undefined
    $('staffPassword').value=$('fee').value=$('monthlyPrice').value=''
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
      res.status===403?'Staff password not accepted.':'Cannot verify this fee. Restore the standard prices and try again.')
    const result=await res.json()
    if(!result.id || !(Date.parse(result.expires)>Date.now()))throw Error()
    clearTimeout(timer)
    timer=setTimeout(()=>{
      $('staffFee').open=true
      message('Approval expired. Restore the standard prices and apply again before payment.',true)
      redraw(false)
    },Date.parse(result.expires)-Date.now()+50)
    return result
  }
  const read=()=>{
    const fee=cents($('fee').value.trim())
    return fee!==null && fee>=100 && fee<=context().max ? fee : null
  }
  const readMonthly=()=>cents($('monthlyPrice').value.trim())
  async function apply(){
    const {email,shop,category,version,max,baseRate,billing,busy,live}=context()
    const canSetRate=billing==='monthly'||billing==='annual'
    if(!live || pending || busy || approval)return
    const num=read()
    const rate=canSetRate?readMonthly():null
    if(edit && (num===null || (canSetRate && !rate)))return
    if(!edit && !$('staffPassword').value)return message('Enter your staff password.',true)
    pending=true
    $('fee').readOnly=$('monthlyPrice').readOnly=true
    redraw(false)
    try{
      if(!edit){
        const unlock=request({action:'unlock',email,shop,category,version,password:$('staffPassword').value})
        $('staffPassword').value=''
        edit=await unlock
        $('feeUnlock').hidden=true
        $('feeEdit').hidden=$('resetFee').hidden=false
        $('fee').value=(max/100).toFixed(2)
        $('monthlyPriceLabel').hidden=!canSetRate
        $('monthlyPrice').value=canSetRate?(baseRate/100).toFixed(2):''
        $('fee').select()
        message(billing==='annual'
          ? 'Set the monthly rate for 12 prepaid months. Annual savings apply to service only. One card payment, no renewals.'
          : 'Adjust the prices for this business, then confirm before the customer signs.')
      }else{
        const override=canSetRate && rate!==baseRate
        const fixed=await request({action:'confirm',token:edit.id,amount:num,...(override?{monthly:rate}:{})})
        if(fixed.amount!==num || (override && fixed.monthly!==rate))throw Error()
        approval=fixed
        edit=undefined
        amount=num
        monthly=canSetRate?rate:undefined
        $('feeEdit').hidden=true
        const service=billing==='annual'?', 12 months at '+dollars(rate)+' each. One payment of '+dollars(context().total)+' after savings, including onboarding'
          : canSetRate?', '+dollars(rate)+' per month':''
        message('Approved for this business: '+dollars(num)+' onboarding'+service+'. Review and sign within 30 minutes.')
      }
    }catch(e){message(e.message?.startsWith('Staff ')||e.message?.startsWith('Too many')?e.message:'Could not verify this fee. Restore the standard prices or try again.',true)}
    finally{
      pending=false
      $('fee').readOnly=$('monthlyPrice').readOnly=false
      redraw(!!(approval||edit))
    }
  }
  $('applyFee').onclick=$('confirmFee').onclick=apply
  $('fee').oninput=$('monthlyPrice').oninput=()=>{
    const next=read(), {billing,max}=context(), rate=readMonthly()
    const canSetRate=billing==='monthly'||billing==='annual'
    const invalid=next===null || (canSetRate && !rate)
    $('confirmFee').disabled=invalid
    if(!invalid){
      amount=next
      monthly=canSetRate?rate:undefined
    }
    message(next===null?'Enter an onboarding fee from $1.00 to '+dollars(max)+'.':
      invalid?'Enter a positive monthly price in dollars and cents.':
      'Updated total today · '+dollars(context().total)+'. Confirm these prices to continue.',invalid)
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
  return {clear,get pending(){return pending},get amount(){return amount},get monthly(){return monthly},get id(){return approval?.id},
    blocked:()=>pending||!!edit||expired(),editing:()=>!!edit}
}
