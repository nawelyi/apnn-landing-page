const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
const timeLabel=v=>{
  const [h,m]=v.split(':')
  return (+h%12||12)+':'+m+(+h<12?' AM':' PM')
}
export function weeklyHours($,refresh){
  for(const code of 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' '))
    $('state').add(new Option(code,code,code==='LA',code==='LA'))
  const rows=days.map((day,index)=>{
    const row=document.createElement('div')
    row.className='weekday'
    row.innerHTML='<label>'+day+'<select id="day'+index+'"><option>Open</option><option>Closed</option><option>24 hours</option><option>By appointment</option></select></label>'+
      '<label>Opens<input type="time" value="09:00" required aria-label="'+day+' opens"></label>'+
      '<label>Closes<input type="time" value="17:00" required aria-label="'+day+' closes"></label>'
    $('weekRows').append(row)
    const [status,start,end]=row.querySelectorAll('select,input')
    if(index>=5)status.value='Closed'
    return {day,status,start,end}
  })
  $('copyHours').onclick=()=>{
    for(const row of rows.slice(1,5))for(const k of ['status','start','end'])row[k].value=rows[0][k].value
    refresh()
  }
  return ()=>{
    const blocks=[]
    for(const {day,status,start,end} of rows){
      const open=status.value==='Open'
      for(const field of [start,end])field.parentElement.hidden=field.disabled=!open
      let hours=status.value
      if(open && start.value && end.value)
        hours=timeLabel(start.value)+'–'+timeLabel(end.value)+(start.value>end.value?' (+1 day)':'')
      const prev=blocks.at(-1)
      if(prev?.hours===hours)prev.last=day.slice(0,3)
      else blocks.push({first:day.slice(0,3),hours})
    }
    return blocks.map(({first,last,hours})=>first+(last?'–'+last:'')+' '+hours).join(' · ')
  }
}
