// Estimate stripe frequency from local spectra. A Hann window limits edge leakage.
const N=64, tau=2*Math.PI
const hann=Array.from({length:N},(_,i)=>.5-.5*Math.cos(tau*i/N))
function fft(a,b,k,s){
  for(let i=1,j=0;i<N;i++){
    let bit=N>>1
    while(j&bit){j^=bit;bit>>=1}
    j|=bit
    if(i<j){
      const p=k+i*s,q=k+j*s,t=a[p]
      const u=b[p];b[p]=b[q];b[q]=u
      a[p]=a[q];a[q]=t
    }
  }
  for(let len=2;len<=N;len*=2){
    let c=Math.cos(tau/len),d=Math.sin(tau/len)
    for(let i=0;i<N;i+=len){
      let x=1,y=0
      for(let j=0;j<len/2;j++){
        const p=k+(i+j)*s,q=p+s*len/2
        const u=x*a[q]-y*b[q],v=x*b[q]+y*a[q]
        a[q]=a[p]-u;b[q]=b[p]-v;a[p]+=u;b[p]+=v
        let t=c*x-d*y;y=d*x+c*y;x=t
      }
    }
  }
}
function detect(data,w){
  let a=new Float32Array(N*N),b=a.slice(),peaks=[]
  for(let row=-2;row<=2;row++)for(let col=-2;col<=2;col++){
    const start=Math.round(w*(.5+row*.12)-32)*w+Math.round(w*(.5+col*.12)-32)
    b.fill(0)
    for(let y=0;y<N;y++){
      for(let x=0;x<N;x++)a[y*N+x]=(data[4*(start+y*w+x)+1]-128)*hann[x]*hann[y]
      fft(a,b,y*N,1)
    }
    for(let x=0;x<N;x++){
      fft(a,b,x,N)
    }
    let peak=0,total=0,px,py
    for(let y=0;y<32;y++)for(let x=-31;x<=31;x++){
      let i=y*N+((x+64)%64),r=x*x+y*y
      if(r<17||r>850)continue
      let p=a[i]*a[i]+b[i]*b[i]
      total+=p
      if(p>peak){peak=p;px=x;py=y}
    }
    if(peak>1.5e6&&peak>total*.045)peaks.push([px,py,Math.sqrt(peak)*peak/total])
  }
  let best=0,result
  for(let [x,y] of peaks){
    let sx=0,sy=0,sum=0,n=0
    for(let [u,v,p] of peaks){
      if(u*x+v*y<0){u=-u;v=-v}
      if((x-u)**2+(y-v)**2<10){sx+=p*u;sy+=p*v;sum+=p;n++}
    }
    if(n>=2&&sum>best){best=sum;result=[sx/sum/N,sy/sum/N]}
  }
  return result
}

// Two separable moving averages approximate a Gaussian with constant cost per pixel.
function blur(a,tmp,w,r,passes=1){
  for(let pass=0;pass<passes;pass++)for(let row=0;row<2;row++){
    const src=row?tmp:a,dst=row?a:tmp,step=row?w:1
    for(let j=0;j<w;j++){
      let i=row?j:j*w,sum=0
      for(let k=0;k<r;k++)sum+=src[i+k*step]
      for(let k=0;k<w;k++,i+=step){
        if(k+r<w)sum+=src[i+r*step]
        if(k>r)sum-=src[i-(r+1)*step]
        dst[i]=sum/(2*r+1)
      }
    }
  }
}
let buffers=[]
function decode(data,w,fx,fy){
  if(buffers[0]?.length!==w*w)buffers=Array.from({length:6},()=>new Float32Array(w*w))
  const [a,b,u,v,t,mean]=buffers
  let f=Math.hypot(fx,fy)
  for(let i=0;i<w*w;i++)mean[i]=data[i*4+1]
  blur(mean,t,w,Math.round(.55/f))
  const c=Math.cos(tau*fx),s=Math.sin(tau*fx)
  for(let y=0;y<w;y++){
    let x0=Math.cos(tau*fy*y),y0=Math.sin(tau*fy*y)
    for(let i=y*w;i<(y+1)*w;i++){
      const g=data[i*4+1]-mean[i]
      a[i]=x0*g;b[i]=y0*g
      let z=x0*c-y0*s;y0=x0*s+y0*c;x0=z
    }
  }
  let r=Math.max(1,Math.round(.26/f))
  for(let field of [a,b]){
    blur(field,t,w,r)
    if(f<.18)blur(field,t,w,1)
  }
  u.set(a);v.set(b)
  for(let field of [u,v])blur(field,t,w,Math.round(1.25/f),2)
  // Compare local phase with the surrounding carrier, suppress low-signal areas.
  for(let i=0;i<w*w;i++){
    let strength=u[i]*u[i]+v[i]*v[i]
    let dot=a[i]*u[i]+b[i]*v[i]
    mean[i]=strength<2?255:105+160*dot/Math.sqrt((strength+2)*(a[i]*a[i]+b[i]*b[i]+12))
  }
  blur(mean,t,w,1)
  for(let i=0;i<w*w;i++){
    const k=4*i
    data[k]=data[k+1]=data[k+2]=(mean[i]-175)*1.9+160
  }
}
