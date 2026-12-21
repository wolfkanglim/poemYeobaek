/* 홈페이지 전체 배경 — TextEffectAnimation 장면 (MATRIX 텍스트 파티클 · 별 · 글자 비) */
const canvas = document.createElement('canvas');
canvas.id = 'site-background';
canvas.className = 'site-background';
canvas.setAttribute('aria-hidden', 'true');
document.body.prepend(canvas);
const ctx = canvas.getContext('2d');
canvas.width = window.innerWidth;
canvas.height = window.innerHeight;
let adjustX = 15;
let adjustY = 5;
let bulletsArray = [];
let particlesArray = [];
let mouse = {
    x: null,
    y: null,
    radius: 50
}
/////bullets to mouse


window.addEventListener('mousemove', function(event){
    mouse.x = event.x;
    mouse.y = event.y;
})


ctx.fillStyle = '#111';
ctx.font = '900 18px Gowun Batang';
ctx.fillText('D A V I D', 0, 30);
const textCoordinates = ctx.getImageData(-70, 10, 560, 1100);

class Particle{
    constructor(x, y){
        this.x = x;
        this.y = y;
        this.size = 2;
        this.baseX = this.x;
        this.baseY = this.y;
        this.density = (Math.random() * 20) + 1;
    }
    draw(){        
        ctx.fillStyle = '#ddd';
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.closePath();
        ctx.fill();
        }
    update(){
        let dx = mouse.x - this.x;
        let dy = mouse.y - this.y;       
        let distance = Math.sqrt(dx * dx + dy * dy);
        let pushDirectionX = dx / distance;
        let pushDirectionY = dy / distance;
        let maxDistance = mouse.radius;
        let force = (maxDistance - distance) / maxDistance;
        let directionX = pushDirectionX * force * this.density;
        let directionY = pushDirectionY * force * this.density;
        if(distance < mouse.radius){
            this.size = 4;
            this.x -= directionX;
            this.y -= directionY;
        } else {
            this.size = 3;
            if(this.x !== this.baseX){
                let dx = this.x - this.baseX;
                this.x -= dx / 5;
            }
            if(this.y !== this.baseY){
                let dy = this.y - this.baseY;
                this.y -= dy / 5;
            }
        }
    }
}
//particles on canvas
/* function init(){
        particlesArray = [];
        for(let i = 0; i < 500; i++){
            let x = Math.random() * canvas.width;
        let y = Math.random() * canvas.height;
        particlesArray.push(new Particle(x, y));        
        }        
    } */
    //particles on text
    function init(){
        particlesArray = [];
        for(let y = 0, y2 = textCoordinates.height; y < y2; y++){
            for(let x = 0, x2 = textCoordinates.width;x < x2; x++){ 
                if(textCoordinates.data[(y * 4 * textCoordinates.width) + (x * 4) + 3] > 128){
                let positionX = x + adjustX;
                let positionY = y + adjustY;                             
                particlesArray.push(new Particle(positionX * 10, positionY * 10));
                }
            }
        }
    }

    init();

function animate(){
    //ctx.clearRect(0,0, canvas.width, canvas.height);
   // ctx.fillStyle = 'rgba(0, 0, 0, 0.1)';
    //ctx.fillRect(0, 0, canvas.width, canvas.height);
    for( let i = 0; i < particlesArray.length; i++){
        particlesArray[i].draw();
        particlesArray[i].update();
    }
    connect();
    requestAnimationFrame(animate);
}
animate();

function connect(){
    for(let a = 0; a < particlesArray.length; a++){
        for(let b = a; b < particlesArray.length; b++){
            let dx = particlesArray[a].x - particlesArray[b].x;
            let dy = particlesArray[a].y - particlesArray[b].y;

            let distance = Math.sqrt(dx * dx + dy * dy);
            if(distance < 18){
                ctx.strokeStyle = '#ddd';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(particlesArray[a].x, particlesArray[a].y);
                ctx.lineTo(particlesArray[b].x, particlesArray[b].y);
                ctx.stroke();
            }
        }
    }
}

///////////bullet//////////
var bulletsOnScreen = 30;
 bulletsArray = [];

function random(min, max) {
    return min + Math.random() * (max - min + 1);
};

function createBullet() {
    for(var i = 0; i < bulletsOnScreen; i++){
        bulletsArray.push({
            x: Math.random() * canvas.width,  
            y: Math.random() * canvas.height,  
            opacity: Math.random(),  
            speedX: random(-0.5, 0.5),  
            speedY: random(-0.5, 0.5),    
            radius:random(0.5, 2),
        })
    }
};

function drawBullet(){
    for(var i = 0; i < bulletsArray.length; i++){    
        var gradient = ctx.createRadialGradient(  
            bulletsArray[i].x,   
            bulletsArray[i].y,   
            0,                     
            bulletsArray[i].x,   
            bulletsArray[i].y,   
            bulletsArray[i].radius  
            );

            gradient.addColorStop(0, "rgba(255, 255, 102," + bulletsArray[i].opacity + ")");  // white
            gradient.addColorStop(.8, "rgba(102, 255, 255," + bulletsArray[i].opacity + ")");  // bluish
            gradient.addColorStop(1, "rgba(255, 47, 249," + bulletsArray[i].opacity + ")");   // lighter bluish
          
            ctx.beginPath(); 
            ctx.arc(
            bulletsArray[i].x,  
            bulletsArray[i].y,  
            bulletsArray[i].radius,  
            0,                         
            Math.PI*2,                 
            false                     
            );

        ctx.fillStyle = gradient;   
        ctx.fill();                 
    }
};

function moveBullet(){
    for (var i = 0; i < bulletsArray.length; i++) {
        bulletsArray[i].x += bulletsArray[i].speedX;     
        bulletsArray[i].y += bulletsArray[i].speedY;     

        if (bulletsArray[i].y > canvas.height) {                                                                               
            bulletsArray[i].x = Math.random() * canvas.width * 1.5;
            bulletsArray[i].y = -50;
        }
        //console.log(bulletsArray[i].x, bulletsArray[i].y);
    }
};

function updateBullet() {
    //ctx.clearRect(0, 0, w, h);   
    drawBullet();
    moveBullet();
    requestAnimationFrame(updateBullet);
};

updateBullet();
createBullet();


////////////rain Effect

let h = 0;

class Symbol {
    constructor(x, y, fontSize, canvasHeight){
        this.characters = 'ㅂㅈㄷㄱ쇼ㅕㅑㅔㅐㅣㅏㅓㅗㅎㄹㄹㅇㄴㅌㅊ퓨ㅜㅡㅘㅓㅣㅁㄴㅇㄹ호ㅓ교젹ㅈ허ㅏㅁ\ㅋㅌㅊ퓨ㅜㅡㅊㅌㅋ\모ㅗㅗㅗㅗㅎㅎㅎㅎㅎㅈㅈㅈㅈㄷㄷㄷㄷㅅㅅㅅㅅㅌㅌㅌㅌㅋㅋㅋㅋㅋ\\\ㅍㅍㅍㅍㄹㄹㄹㄹㄹㅇㅇㅇㅇㄴㄴㄴㅁ...훈민정음 언해        世·솅宗御·엉製·졩訓·훈民민正·音나·랏:말·미 中國·귁·에 달·아 文문字··와·로        서르 ·디 아·니· ·이런 젼··로 어·린 百·  훈민정음      姓··이 니르·고·져 ··배 이·셔·도 ·:내 제 ··들        시·러 펴·디 :몯 ·노·미 하·니·라. ·내 ·이· 爲·윙··야        :어엿·비 너·겨 ·새·로 ·스·믈 여·듧字·· ·노·니        :사:마·다 :수·니·겨·날·로·메便뼌安킈·고·져니·라   훈민정음     ㄱ· :엄쏘·리·니 君군ㄷ字· ·처 ·펴·아·나 소·리 ··니   훈민정음     ··쓰·면 虯ㅸ字· ·처 ·펴·아·나 소·리 ··니·라. ㅸ        ㅋ· :엄쏘·리·니 快·쾡ᅙ字· ·처 ·펴·아·나 소·리 ··        니·라        ㆁ· :엄쏘·리·니 業·字· ·처 ·펴·아·나 소·리 ··        니·라.        ㄷ· ·혀쏘·리·니 斗:ㅸ字· ·처 ·펴·아·나 소·리 ··니   훈민정음     ··쓰·면 覃땀ㅂ字· ·처 ·펴·아·나 소·리 ··니·라        ㅌ· ·혀쏘·리·니 呑ㄷ字· ·처 ·펴·아·나 소·리 ··        니·라.        ㄴ· ·혀쏘·리·니 那낭ᅙ字· ·처 ·펴·아·나 소·리 ·        니·라.        ㅂ· 입시·울쏘·리·니彆字·처·펴·아·나 소·리  훈민정음      ·니        ··쓰·면 步뽕ᅙ字· ·처 ·펴·아·나 소·리 ··니·라        ㅍ· 입시·울쏘·리·니 漂ㅸ字· ·처 ·펴·아·나 소·리    훈민정음훈민정음    ··니·라.        ㅁ입시·울쏘·리·니彌밍ᅙ字·처·펴·아·나소·리        니·라.  훈민정음      ㅈ·니쏘·리·니卽·즉字·처·펴·아·나 소·리 ··니        ··쓰·면 慈ᅙ字· ·처 ·펴·아·나 소·리 ··니라        ㅊ· ·니쏘·리·니 侵침ㅂ字· ·처 ·펴·아·나 소·리         니·라        ㅅ·니쏘·리·니戌·字·처·펴·아·나소·리·니라.       ··쓰·면邪썅ᅙ字·처·펴·아·나소·리니·라. 훈민정음       ᅙ· 목소·리·니 挹字 ·처 ·펴·아·나 소·리 ··니·라.        ㅎ· 목소리니 虛헝ᅙ字 ·처 ·펴·아·나 소·리 ··니 훈민정음       ··쓰·면 洪ㄱ字· ·처 ·펴·아나 소·리 ··니·라.        ㅇ· 목소·리·니 欲·욕字· ·처 ·펴·아·나 소·리 ··니·라.        ㄹ· 半·반·혀쏘·리·니 閭령ᅙ字 ·처 ·펴·아·나 소·리        니·라.        ㅿ·半·반·니쏘·리·니穰ㄱ字·처·펴·아·나소·리        니·라.        ㆍ呑ㄷ字·가온·소·리니·라.        ㅡ·卽·즉字가·온·소·리·라.        ㅣ·侵침ㅂ字가·온·소·리 ·니·라.        ㅗ·洪ㄱ字가·온·소·리 니·라.        ㅏ· 覃땀ㅂ字 가·온·소·리 ··니·라.        ㅜ·君군ㄷ字가·온·소·리 ·라.        ㅓ業字가·온·소·리 니·라.        ㅛ· 欲·욕字 가·온·소·리 ··니·라.        ㅑ· 穰ㄱ字 가·온·소·리 ··니·라.        ㅠ·戌·字 가·온·소·리니·라.        ㅕ彆·字 가·온·소·리 니·라.        乃:냉終ㄱ 소·리·다·시 ·첫소·리· ·니·라. ㅇ·입        시·울쏘·리 아·래 니··쓰·면 입시·울가·야·소·리 외·니·라.        ·첫소·리· ·어·울·워 디·면 쓰·라. 乃:냉終ㄱ 소·리·도        가·지·라. ㆍ·와 ㅡ·와 ㅗ·와 ㅜ·와 ㅛ·와 ㅠ·와·란 ·첫소·리 아·래        브·텨 ·쓰·고, ㅣ·와 ㅏ·와 ㅓ·와 ㅑ·와 ㅕ·와·란 ·올녀·긔 부·텨        ·쓰·라. 믈읫 字·ㅣ 모·로·매 어·우러·소·리 :이·니, :왼녀·긔         點뎜·을 더으·면 ·노· 소·리·오 點:뎜·이 :둘히·면 上:        聲·이·오 點:뎜·이 :업스·면 平聲·이·오 入입聲·은 點:뎜        더·우·믄 가·지로· 니·라        中國·귁 소·리·옛 ·니쏘·리· 齒:칭頭·와 正·齒:칭·왜         요· 잇·니 ᅎᅔᅏᄽᄼ字 齒:칭頭·ㅅ소·리·예 ·고 ᅐ        ᅕᅑᄾᄿ字·正·齒:칭·예 ·니 :엄:·과 ·혀·와 입시·울·와        목소·리·옛字·中國·귁 소·리·예 通·히 ·니·라.   1. 춘사(春詞)압개예 안 것고 뒫뫼희  비췬다	떠라떠라밤믈은 거의 디고 낟믈이 미러 온다至지匊국悤총 至지匊국悤총 於어思사臥와江강村촌 온갓 고지 먼 빗치 더옥 됴타날이 덥도다 믈 우희 고깃 떧다 드러라 닫 드러라며기 둘식 세식 락가락 고야至지匊국悤총 至지匊국悤총 於어思사臥와낫대 쥐여 잇다 濁탁酒쥬ㅅ甁병 시릿냐東동風풍이 건듣 부니 믉결이 고이 돋 라라, 돋 라라동湖호 도라보며 西서湖호로 가쟈스라.至지匊국悤총 至지匊국悤총 於어思사臥와압 뫼히 디나가고 뒫 뫼히 나아온다우 거시 벅구기가 프른 거시 버들숩가이어라 이어라漁어村촌 두어 집이  속의 나락들락至지菊국悤총 至지菊국悤총 於어思臥와말가 기픈 소희 온갇 고기 뛰노다고은 볕티 쬐얀 물결이 기름다.이어라, 이어라그믈을 주어 두랴 낙시 노흘일가至지菊국悤총 至지菊국悤총 於어思臥와濯탁纓영歌가의 興흥이 나니 고기도 니즐노라夕석陽양의 빗겨시니 그만여 도라가쟈돋 디여라, 돋 디여라岸안柳류汀뎡化화 고비고비 롭고야.至지菊국悤총 至지菊국悤총 於어思臥와三삼公공을 블리소냐 萬만事를 각랴防방草초를 와 보며 蘭난芷지도 뜨더보쟈 셰여라  셰여라一일葉엽片편舟쥬에 시른 거시 므스것고至지匊국悤총 至지匊국悤총 於어思사臥와갈 제 뿐이오 올 제 이로다醉취야 얻다가 여흘 아 리려다. 여라,  여라落락紅홍이 흘러오니 桃도源원이 갓갑도다.至지菊국悤총 至지菊국悤총 於어思臥와人인世세紅홍塵딘이 언나 렷니낙시줄 거더노코 篷봉窓창의 을 보쟈.닫 디여라, 닫 디여라 밤 들거냐 子자規규 소 게 다.至지菊국悤총 至지菊국悤총 於어思臥와나믄 興흥이 無무窮궁니 갈 길흘 니젓땃다來日일이 또 업스랴 봄밤이 몃 덛 리 브텨라,  브텨라낫로 막삼고 柴싀扉비 자보쟈至지菊국悤총 至지菊국悤총 於어思臥와漁어父부生생涯애 이렁구러 디낼로다살어리살어리랏다靑山애 살어리랏다멀위랑래랑먹고靑山애 살어리랏다얄리얄리얄랑셩얄라리얄라우러라우러라 러러라새여널라와시름한 나도	고니러 우니로라얄리얄리얄라셩얄라리얄라가던새가던새본다믈아래 가던새 본다잉무든 章글란 가지고믈아래 가던새 본다얄리얄리얄라셩얄라리얄라이링공 뎌링공야나즈란 디내와손뎌오리도 가리도 업슨바므란  엇디호리라얄리얄리얄라셩얄라리얄라어듸라 더디던 돌코누리라 마치던 돌코리도 괴리도 업시마자셔 우니노라얄리얄리얄랑셩얄라리얄라살어리살어리랏다바래 살어리랏다조기 구조개랑 먹고바래 살어리랏다얄리얄리얄라셩얄라리얄라가다가 가다가 드로라에졍지 가다가 드로라사미 대예 올아셔금을 혀거를 드로라얄리얄리얄라셩얄라리얄라다니 브른 도긔설진 강수를 비조라조롱곳 누로기 미와 잡사와니내엇디 리잇고얄리얄리얄라셩얄라리얄라툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗 툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗        툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗        툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗        툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗        툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗        툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗        툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗툐뭉셩붹뮷여려뎌샇륳삻뜌쀼쓔껗ㅈㅍ먀릭ㄴ숗        ';



        
        this.x = x;
        this.y = y;
        this.fontSize = fontSize;
        this.canvasHeight = canvasHeight;
        this.text = '';
    }
    draw(context){
        let colors = 'hsl(' + h +', 100%, 50%)';
        this.text = this.characters.charAt(Math.floor(Math.random() * this.characters.length));
       
        // context.fillStyle = '#80ff00';
        //context.font = 'fontSize,Dongle';
        context.fillStyle = colors;
        context.fillText(this.text, this.x * this.fontSize, this.y * this.fontSize);
        if(this.y * this.fontSize > this.canvasHeight && Math.random() > 0.98){
            this.y = 0;
        } else {
             this.y += 0.25; //rain drop speed rate
            }
        }     
}

class Effect{
    constructor(canvasWidth, canvasHeight){
        this.canvasWidth = canvasWidth;
        this.canvasHeight = canvasHeight;
        this.fontSize = 18;
        this.columns = this.canvasWidth/this.fontSize;
        this.symbols = [];
        this.#initialize();
    }
    #initialize(){
    for(let i = 0; i < this.columns; i++){
        this.symbols[i] = new Symbol(i, 0, this.fontSize, this.canvasHeight);
        }
    }
    resize(width, height) {
        this.canvasWidth = width;
        this.canvasHeight = height;
        this.columns = this.canvasWidth / this.fontSize;
        this.symbols = [];
        this.#initialize();
    } 
    
}

const effect = new Effect(canvas.width, canvas.height);
let lastTime = 0;
let fps = 10;
let nextFrame = 1000 / fps;
let timer = 0;

function animateRain(timeStamp){
    const deltaTime = timeStamp - lastTime;
    lastTime = timeStamp;
    h += 4;
    
    if(timer > nextFrame){
        ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
    ctx.fillRect(0,0,canvas.width, canvas.height);
    ctx.font = effect.fontSize + 'px monospace' ;
    effect.symbols.forEach(symbol => symbol.draw(ctx));
    timer = 0;
    
    } else {
          timer += nextFrame;
    }
  
    requestAnimationFrame(animateRain);
}
animateRain(0);

window.addEventListener('resize', function(){
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    effect.resize(canvas.width, canvas.height);
});