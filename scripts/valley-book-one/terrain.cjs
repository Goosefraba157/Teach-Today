// Optional preflight before pack.mjs. Use original overview JPEGs plus twelve
// independently painted PNG panels in an external art directory. The viewport
// coordinates below also define the registration targets for each panel.
const {chromium}=require('playwright');
const {readFileSync,writeFileSync}=require('node:fs');
const {join,resolve}=require('node:path');
const [art,dist]=process.argv.slice(2);
if(!dist||resolve(art)===resolve(dist))throw Error('Provide separate art and output folders');
const grid=[[0,0,620,518],[559,0,610,518],[1108,0,563,518],[0,444,620,497],[559,444,610,497],[1108,444,563,497],[0,0,604,535],[534,0,588,535],[0,453,604,513],[534,453,588,513],[0,900,604,502],[534,900,588,502]];
const asset=f=>'data:image/'+(f.endsWith('.png')?'png':'jpeg')+';base64,'+readFileSync(join(art,f)).toString('base64');

async function render({source,panels,boxes,cols,width,height}){
 const load=async src=>{const img=new Image();img.src=src;await img.decode();return img};
 const original=await load(source),W=original.width,H=original.height;
 const canvas=document.createElement('canvas');
 function pixels(img,w,h){
  canvas.width=w;canvas.height=h;
  const c=canvas.getContext('2d',{willReadFrequently:true});
  c.imageSmoothingQuality='high';c.drawImage(img,0,0,w,h);
  return c.getImageData(0,0,w,h).data
 }
 function luminance(p){
  const a=new Float32Array(p.length/4);
  for(let j=0;j<a.length;j++)a[j]=.3*p[4*j]+.6*p[4*j+1]+.1*p[4*j+2];
  return a
 }
 const ref=luminance(pixels(original,W,H));
 const out=new ImageData(width,height),dest=out.data;
 const clamp=t=>Math.max(0,Math.min(1,t));
 const ease=t=>{t=clamp(t);return t*t*(3-2*t)};
 const mix=(a,b,t)=>a+(b-a)*t;
 for(let i=0;i<panels.length;i++){
  const img=await load(panels[i]),[X,Y,w,h]=boxes[i];
  const sample=luminance(pixels(img,w,h)),src=pixels(img,img.width,img.height);
  // Register a sparse grid of local luminance patches against the original
  // landmark coordinates. Penalize long jumps and smooth unreliable matches.
  const step=26,nx=Math.ceil(w/step)+1,ny=Math.ceil(h/step)+1;
  const dx=[],dy=[];
  for(let v=0;v<ny;v++)for(let u=0;u<nx;u++){
   const x=Math.min(w-31,Math.max(30,u*step)),y=Math.min(h-31,Math.max(30,v*step));
   let best=-Infinity,ax=0,ay=0;
   for(let b=-16;b<=16;b++)for(let a=-16;a<=16;a++){
    let rr=0,ss=0,r=0,s=0,rs=0;
    for(let j=-12;j<=12;j+=3)for(let k=-12;k<=12;k+=3){
     const t=ref[(y+Y+j)*W+x+X+k],q=sample[(y+b+j)*w+x+a+k];
     rr+=t*t;ss+=q*q;r+=t;s+=q;rs+=t*q
    }
    const corr=(rs-r*s/81)/Math.sqrt((rr-r*r/81+1)*(ss-s*s/81+1))-.0007*(a*a+b*b);
    if(corr>best){best=corr;ax=a;ay=b}
   }
   dx.push(ax*ease(best/.5));dy.push(ay*ease(best/.5))
  }
  function smooth(field){
   return field.map((val,k)=>{
    const x=k%nx,y=Math.floor(k/nx);
    return (4*val+field[x?k-1:k]+field[x<nx-1?k+1:k]+field[y?k-nx:k]+field[y<ny-1?k+nx:k])/8
   })
  }
  const fx=smooth(smooth(dx)),fy=smooth(smooth(dy));
  const left=i%cols?boxes[i-1][0]+boxes[i-1][2]-X:0;
  const top=i>=cols?boxes[i-cols][1]+boxes[i-cols][3]-Y:0;
  for(let j=Math.round(Y*height/H);j<Math.round((Y+h)*height/H);j++){
   const y=(j+.5)*H/height-Y,v=Math.floor(y/step),ty=y/step-v;
   for(let k=Math.round(X*width/W);k<Math.round((X+w)*width/W);k++){
    const x=(k+.5)*W/width-X,u=Math.floor(x/step),tx=x/step-u,l=v*nx+u;
    const field=d=>mix(mix(d[l],d[l+1],tx),mix(d[l+nx],d[l+nx+1],tx),ty);
    const px=Math.max(0,Math.min(img.width-1.001,(x+field(fx))*img.width/w-.5));
    const py=Math.max(0,Math.min(img.height-1.001,(y+field(fy))*img.height/h-.5));
    const a=Math.floor(px),b=Math.floor(py),q=4*(b*img.width+a),r=q+4*img.width;
    const weight=(left?ease((x/left-.35)/.3):1)*(top?ease((y/top-.35)/.3):1);
    const p=(j*width+k)*4;
    for(let c=0;c<3;c++){
     const color=mix(mix(src[q+c],src[q+c+4],px-a),mix(src[r+c],src[r+c+4],px-a),py-b);
     dest[p+c]=mix(dest[p+c],color,weight)
    }
    dest[p+3]=255
   }
  }
 }
 canvas.width=width;canvas.height=height;canvas.getContext('2d').putImageData(out,0,0);
 return canvas.toDataURL('image/jpeg',.95).split(',')[1]
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const page=await browser.newPage();
  for(const [file,start,cols,width,height] of [['valley.jpg',0,3,3840,2162],['vertical.jpg',6,2,2560,3200]]){
   const boxes=grid.slice(start,start+6),panels=boxes.map((_,i)=>asset('panel'+(start+i)+'.png'));
   const jpg=await page.evaluate(render,{source:asset(file),panels,boxes,cols,width,height});
   writeFileSync(join(dist,file),Buffer.from(jpg,'base64'));console.log(file,width,height)
  }
 }finally{await browser.close()}
})();
