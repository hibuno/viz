#version 300 es
precision highp float;
uniform bool u_dust;
uniform vec2 u_res, u_travel;
uniform float u_time, u_dust_time, u_gust, particleCount, particleSize, particleSpeed, particleAlpha;
uniform float posX, posY, diameter, flatShape, showLogo;
uniform float particleOrigin, particleX, particleY, particleSpread, particleDirection, particleAngle;
uniform float particleEffect, turbulence, u_dust_distance;
out float opacity;
out vec2 streak;

// Stable per-mote properties, independent of the frame rate and viewport.
float random(float seed){
    return fract(sin(seed*12.9898+78.233)*43758.5453);
}
void main(){
    opacity=0.;
    streak=vec2(0.);
    if(!u_dust){
        vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
        gl_Position=vec4(p*2.-1.,0.,1.);
        return;
    }
    float id=float(gl_VertexID);
    if(id>=1250.*particleCount*(particleOrigin>0.5 ? .38 : 1.)){
        gl_Position=vec4(2.,2.,0.,1.);
        gl_PointSize=1.;
        return;
    }
    float depth=random(id+1423.);
    float speed=.4+1.3*depth;
    float angle=random(id+2718.)*6.2831853;
    float t=u_dust_time;
    float phase=t*(.33+.44*random(id+4039.))+angle;
    float scale=min(u_res.y,u_res.x*1.26);
    vec2 units=scale/u_res;
    vec2 axis=vec2(cos(angle),sin(angle));
    vec2 heading=vec2(cos(radians(particleAngle)),sin(radians(particleAngle)));
    vec2 seed=vec2(random(id+.3),random(id+7481.));
    float distance=t*.025+u_dust_distance;
    vec2 eddy=.019*turbulence*vec2(sin(phase),cos(phase*.73+angle));
    vec2 direction=vec2(1.,.35*sin(u_time*.42));
    float lifeFade=1.;
    vec2 uv;
    if(particleOrigin<.5 && particleDirection<1.5){
        // Wrap only the frame-wide current, fading at the border.
        vec2 flow=u_travel*(.7+.6*random(id+5308.))+t*.009*vec2(axis.x,.55+axis.y);
        if(particleDirection>.5){
            direction=heading;
            flow=heading*distance;
        }
        uv=fract(seed+(flow*speed+eddy)*units);
    }else{
        vec2 center=vec2(.5);
        if(particleOrigin==1.) center=vec2(particleX,100.-particleY)/100.;
        if(particleOrigin==2.) center+=vec2(posX,posY);
        float life=fract(seed.x+distance*speed*(particleDirection==4. ? .28 : 1.65));
        lifeFade=smoothstep(0.,.09,life)*(1.-smoothstep(.65,1.,life));
        float inner=particleOrigin==2. ? .179*diameter : 0.;
        float outer=particleOrigin==0. ? max(u_res.x,u_res.y)/scale*.75 : .56;
        float spread=particleOrigin==0. ? seed.y*.35 : particleSpread*seed.y*.28;
        vec2 start=axis*(inner+spread);
        if(particleDirection<=1.){
            direction=particleDirection==1. ? heading : normalize(vec2(.6,.25)+axis*.45);
            start+=direction*life*outer;
        }else if(particleDirection==4.){
            float orbit=angle+life*6.2831853;
            axis=vec2(cos(orbit),sin(orbit));
            direction=vec2(-axis.y,axis.x);
            start=axis*(inner+.06+spread*2.);
            lifeFade=1.;
        }else{
            bool inward=particleDirection==3.;
            direction=axis*(inward ? -1. : 1.);
            start+=axis*outer*(inward ? 1.-life : life);
        }
        uv=center+(start+eddy)*units;
    }
    vec2 border=min(uv,1.-uv);
    float fade=smoothstep(0.,.045,min(border.x,border.y));
    if(flatShape<.5 && showLogo>.5){
        float radius=length((uv-.5-vec2(posX,posY))*u_res/scale);
        fade*=mix(.08,1.,smoothstep(.14,.24,radius/diameter));
    }
    opacity=fade*lifeFade*particleAlpha*(.48+.52*depth)*(.85+.15*sin(phase*2.));
    float radius=(.0012+.004*pow(depth,3.))*particleSize*scale;
    if(particleEffect==1. || particleEffect==3.) radius*=1.5;
    float stretch=min(2.,u_gust*speed*particleSpeed);
    if(particleEffect==2.) stretch+=1.35;
    streak=vec2(direction.x,-direction.y)*stretch;
    gl_PointSize=max(2.,radius*4.)*(1.+length(streak));
    gl_Position=vec4(uv*2.-1.,0.,1.);
}
