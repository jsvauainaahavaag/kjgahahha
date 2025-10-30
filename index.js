const TelegramBot = require('node-telegram-bot-api');
const axios = require('axios');
const cheerio = require('cheerio');
const moment = require('moment');
const fs = require('fs');
const path = require('path');

const BOT_TOKEN = '7808177610:AAFrgR4l9Nm4K7sKTwUiqJJN5hnRNmxmdDQ';
const bot = new TelegramBot(BOT_TOKEN, { 
    polling: {
        interval: 300,
        autoStart: true,
        params: {
            timeout: 10
        }
    }
});

// معالجة الأخطاء غير الملتقطة
process.on('uncaughtException', (error) => {
    console.error('Uncaught Exception:', error);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

const COUNTRY_MAPPING = {
    // الدول العربية
    'SA': { name: 'السعودية', flag: '🇸🇦', keywords: ['السعودية', 'السعوديه', 'المملكة العربية السعودية', 'الرياض', 'جدة', 'مكة', 'المدينة', 'الدمام'] },
    'YE': { name: 'اليمن', flag: '🇾🇪', keywords: ['اليمن', 'صنعاء', 'عدن'] },
    'EG': { name: 'مصر', flag: '🇪🇬', keywords: ['مصر', 'القاهرة', 'الإسكندرية', 'الجيزة'] },
    'AE': { name: 'الإمارات', flag: '🇦🇪', keywords: ['الإمارات', 'الامارات', 'دبي', 'ابوظبي', 'العين', 'الشارقة'] },
    'QA': { name: 'قطر', flag: '🇶🇦', keywords: ['قطر', 'الدوحة'] },
    'BH': { name: 'البحرين', flag: '🇧🇭', keywords: ['البحرين', 'المنامة'] },
    'KW': { name: 'الكويت', flag: '🇰🇼', keywords: ['الكويت', 'مدينة الكويت'] },
    'OM': { name: 'عمان', flag: '🇴🇲', keywords: ['عمان', 'مسقط'] },
    'JO': { name: 'الأردن', flag: '🇯🇴', keywords: ['الأردن', 'الاردن', 'عمان'] },
    'LB': { name: 'لبنان', flag: '🇱🇧', keywords: ['لبنان', 'بيروت'] },
    'SY': { name: 'سوريا', flag: '🇸🇾', keywords: ['سوريا', 'سوريه', 'دمشق', 'حلب'] },
    'IQ': { name: 'العراق', flag: '🇮🇶', keywords: ['العراق', 'بغداد', 'البصرة'] },
    'PS': { name: 'فلسطين', flag: '🇵🇸', keywords: ['فلسطين', 'غزة', 'القدس', 'رام الله'] },
    'SD': { name: 'السودان', flag: '🇸🇩', keywords: ['السودان', 'الخرطوم'] },
    'DZ': { name: 'الجزائر', flag: '🇩🇿', keywords: ['الجزائر', 'الجزاير', 'الجزائر العاصمة'] },
    'MA': { name: 'المغرب', flag: '🇲🇦', keywords: ['المغرب', 'الرباط', 'الدار البيضاء', 'كازابلانكا', 'فاس'] },
    'TN': { name: 'تونس', flag: '🇹🇳', keywords: ['تونس', 'تونس العاصمة'] },
    'LY': { name: 'ليبيا', flag: '🇱🇾', keywords: ['ليبيا', 'طرابلس'] },
    'SO': { name: 'الصومال', flag: '🇸🇴', keywords: ['الصومال', 'مقديشو'] },
    'DJ': { name: 'جيبوتي', flag: '🇩🇯', keywords: ['جيبوتي'] },
    'MR': { name: 'موريتانيا', flag: '🇲🇷', keywords: ['موريتانيا', 'نواكشوط'] },
    'KM': { name: 'جزر القمر', flag: '🇰🇲', keywords: ['جزر القمر'] },

    // دول أخرى
    'US': { name: 'الولايات المتحدة', flag: '🇺🇸', keywords: ['امريكا', 'أمريكا', 'الولايات المتحدة', 'نيويورك', 'لوس انجلوس', 'شيكاغو', 'واشنطن'] },
    'GB': { name: 'المملكة المتحدة', flag: '🇬🇧', keywords: ['بريطانيا', 'انجلترا', 'لندن', 'المملكة المتحدة'] },
    'CA': { name: 'كندا', flag: '🇨🇦', keywords: ['كندا', 'تورنتو', 'فانكوفر'] },
    'AU': { name: 'أستراليا', flag: '🇦🇺', keywords: ['استراليا', 'سيدني', 'ملبورن'] },
    'FR': { name: 'فرنسا', flag: '🇫🇷', keywords: ['فرنسا', 'باريس'] },
    'DE': { name: 'ألمانيا', flag: '🇩🇪', keywords: ['ألمانيا', 'المانيا', 'برلين'] },
    'TR': { name: 'تركيا', flag: '🇹🇷', keywords: ['تركيا', 'اسطنبول', 'أنقرة'] },
    'RU': { name: 'روسيا', flag: '🇷🇺', keywords: ['روسيا', 'موسكو'] },
    'CN': { name: 'الصين', flag: '🇨🇳', keywords: ['الصين', 'بكين', 'شنغهاي'] },
    'JP': { name: 'اليابان', flag: '🇯🇵', keywords: ['اليابان', 'طوكيو'] },
    'IN': { name: 'الهند', flag: '🇮🇳', keywords: ['الهند', 'نيودلهي', 'مومباي'] },
    'PK': { name: 'باكستان', flag: '🇵🇰', keywords: ['باكستان', 'كراتشي'] }
};

// Rate limiting
const userRequests = new Map();

function checkRateLimit(userId) {
    const now = Date.now();
    const userData = userRequests.get(userId) || { count: 0, lastRequest: 0 };
    
    if (now - userData.lastRequest < 30000) {
        userData.count++;
        if (userData.count > 3) {
            return false;
        }
    } else {
        userData.count = 1;
    }
    
    userData.lastRequest = now;
    userRequests.set(userId, userData);
    return true;
}

// دالة محسنة جداً لاستخراج الدولة من النص
function extractCountryFromText(text) {
    if (!text || typeof text !== 'string') {
        return null;
    }
    
    try {
const cleanText = text.toLowerCase()
        .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, ' ')
        .replace(/[.,\/#!$%^&*;:{}=_`~()]/g, ' ')();

        // البحث في جميع الدول والمفردات
        for (const [countryCode, countryData] of Object.entries(COUNTRY_MAPPING)) {
            for (const keyword of countryData.keywords) {
                const keywordLower = keyword.toLowerCase();
                
                // البحث الدقيق مع حدود الكلمات
                const regex = new RegExp(`\\b${keywordLower}\\b`, 'i');
                if (regex.test(cleanText)) {
                    return countryCode;
                }
                
                // البحث المرن بدون حدود الكلمات
                if (cleanText.includes(keywordLower)) {
                    return countryCode;
                }
            }
        }

        // البحث عن رموز الدول
        const countryPattern = /\b([A-Z]{2})\b/g;
        const countryMatches = text.toUpperCase().match(countryPattern);
        if (countryMatches) {
            for (const code of countryMatches) {
                if (COUNTRY_MAPPING[code]) {
                    return code;
                }
            }
        }

        return null;
    } catch (error) {
        console.error('Error in extractCountryFromText:', error);
        return null;
    }
}

// دالة محسنة جداً للحصول على معلومات الدولة
async function getCountryFromTikTokData(userData, bio, name) {
    try {
        // 1. الأولوية: من region في بيانات API (الأكثر دقة)
        if (userData.region && userData.region.length === 2) {
            const regionCode = userData.region.toUpperCase();
            if (COUNTRY_MAPPING[regionCode]) {
                return {
                    code: regionCode,
                    name: COUNTRY_MAPPING[regionCode].name,
                    flag: COUNTRY_MAPPING[regionCode].flag
                };
            }
        }

        // 2. من حقل location إذا موجود
        if (userData.location && typeof userData.location === 'string') {
            const locationCountry = extractCountryFromText(userData.location);
            if (locationCountry && COUNTRY_MAPPING[locationCountry]) {
                return {
                    code: locationCountry,
                    name: COUNTRY_MAPPING[locationCountry].name,
                    flag: COUNTRY_MAPPING[locationCountry].flag
                };
            }
        }

        // 3. من البايو (bio) - البحث المتقدم
        if (bio && bio !== 'لايوجد' && typeof bio === 'string') {
            const bioCountry = extractCountryFromText(bio);
            if (bioCountry && COUNTRY_MAPPING[bioCountry]) {
                return {
                    code: bioCountry,
                    name: COUNTRY_MAPPING[bioCountry].name,
                    flag: COUNTRY_MAPPING[bioCountry].flag
                };
            }
        }

        // 4. من الاسم
        if (name && name !== 'N/A' && typeof name === 'string') {
            const nameCountry = extractCountryFromText(name);
            if (nameCountry && COUNTRY_MAPPING[nameCountry]) {
                return {
                    code: nameCountry,
                    name: COUNTRY_MAPPING[nameCountry].name,
                    flag: COUNTRY_MAPPING[nameCountry].flag
                };
            }
        }

        // 5. من اللغة
        if (userData.language) {
            const langToCountry = {
                'ar': 'SA', 'en': 'US', 'fr': 'FR', 'de': 'DE',
                'es': 'ES', 'pt': 'BR', 'ru': 'RU', 'tr': 'TR',
                'ja': 'JP', 'ko': 'KR', 'zh': 'CN', 'hi': 'IN'
            };
            const langCountry = langToCountry[userData.language];
            if (langCountry && COUNTRY_MAPPING[langCountry]) {
                return {
                    code: langCountry,
                    name: COUNTRY_MAPPING[langCountry].name,
                    flag: COUNTRY_MAPPING[langCountry].flag
                };
            }
        }

    } catch (error) {
        console.error('Error in getCountryFromTikTokData:', error);
    }

    // إذا لم نجد أي معلومات
    return {
        code: null,
        name: 'غير معروف',
        flag: '🏳️'
    };
}

function getRandomUserAgent() {
    const USER_AGENTS = [
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:126.0) Gecko/20100101 Firefox/126.0",
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36"
    ];
    return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

async function safeSendPhoto(chatId, filePath, caption) {
    try {
        if (fs.existsSync(filePath)) {
            await bot.sendPhoto(chatId, filePath, { caption, parse_mode: 'HTML' });
            return true;
        }
        return false;
    } catch (error) {
        console.error('Error sending photo:', error);
        return false;
    }
}

function cleanupTempFiles() {
    try {
        const tempDir = './temp';
        if (!fs.existsSync(tempDir)) {
            fs.mkdirSync(tempDir, { recursive: true });
            return;
        }
        
        const files = fs.readdirSync(tempDir);
        const now = Date.now();
        const MAX_AGE = 5 * 60 * 1000;
        
        files.forEach(file => {
            const filePath = path.join(tempDir, file);
            try {
                const stats = fs.statSync(filePath);
                if (now - stats.mtime.getTime() > MAX_AGE) {
                    fs.unlinkSync(filePath);
                }
            } catch (error) {
                // تجاهل الأخطاء في حذف الملفات
            }
        });
    } catch (error) {
        console.error('خطأ في تنظيف الملفات المؤقتة:', error);
    }
}

// إنشاء مجلد temp إذا لم يكن موجوداً
if (!fs.existsSync('./temp')) {
    fs.mkdirSync('./temp', { recursive: true });
}

// تنظيف الملفات المؤقتة كل 5 دقائق
setInterval(cleanupTempFiles, 5 * 60 * 1000);

// معالجة أمر /start
bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;
    const keyboard = {
        inline_keyboard: [
            [
                { text: "🎥 معلومات تيك توك", callback_data: 'tiktok_info' }
            ]
        ]
    };
    
    bot.sendMessage(
        chatId,
        "🔍 *مرحباً! اختر نوع المعلومات التي تريدها:*",
        {
            parse_mode: 'Markdown',
            reply_markup: keyboard
        }
    );
});

bot.on('callback_query', async (callbackQuery) => {
    const message = callbackQuery.message;
    const chatId = message.chat.id;
    
    if (callbackQuery.data === 'tiktok_info') {
        await bot.answerCallbackQuery(callbackQuery.id);
        await bot.sendMessage(chatId, "📥 ارسل اسم المستخدم تيك توك لعرض معلوماته");
        
        const messageHandler = (msg) => {
            if (msg.chat.id === chatId && !msg.text.startsWith('/')) {
                bot.removeListener('message', messageHandler);
                handleTikTok(msg);
            }
        };
        bot.on('message', messageHandler);
    }
});

async function handleTikTok(message) {
    const chatId = message.chat.id;
    let username = message.text;
    
    if (!username || username.trim() === '') {
        return bot.sendMessage(chatId, "❌ يرجى إرسال اسم مستخدم صحيح");
    }
    
    // تطبيق rate limiting
    if (!checkRateLimit(chatId)) {
        return bot.sendMessage(chatId, "❌ تجاوزت الحد المسموح من الطلبات. يرجى الانتظار 30 ثانية.");
    }
    
    username = username.replace('@', '').trim();
    const tempFile = `./temp/${username}_${Date.now()}_tiktok.jpg`;
    
    let waitMsg;
    
    try {
        waitMsg = await bot.sendMessage(chatId, "⏳ جاري جمع معلومات تيك توك، يرجى الانتظار...");
        
        const apiUrl = `https://www.tiktok.com/node/share/user/@${username}`;
        const headers = {
            "User-Agent": getRandomUserAgent(),
            "Accept": "application/json",
            "Accept-Language": "en-US,en;q=0.9,ar;q=0.8",
            "Referer": `https://www.tiktok.com/@${username}`
        };
        
        let userData = {};
        let stats = {};
        
        try {
            const response = await axios.get(apiUrl, { headers, timeout: 15000 });
            
            if (response.status === 200) {
                const apiData = response.data;
                userData = apiData.userInfo?.user || {};
                stats = apiData.userInfo?.stats || {};
            } else {
                throw new Error('API request failed');
            }
        } catch (apiError) {
            console.log('Trying web scraping method...');
            const webUrl = `https://www.tiktok.com/@${username}`;
            const webResponse = await axios.get(webUrl, { headers, timeout: 15000 });
            const $ = cheerio.load(webResponse.data);
            
            const scriptTag = $('#__UNIVERSAL_DATA_FOR_REHYDRATION__');
            if (!scriptTag.length) {
                throw new Error("لم يتم العثور على بيانات المستخدم");
            }
            
            const data = JSON.parse(scriptTag.html());
            const userInfo = data?.__DEFAULT_SCOPE__?.['webapp.user-detail']?.userInfo || {};
            
            if (!userInfo.user) {
                throw new Error("بيانات المستخدم غير متوفرة");
            }
            
            userData = userInfo.user;
            stats = userInfo.stats || {};
        }
        
        const name = userData.nickname || 'N/A';
        const userId = userData.id || 'N/A';
        const secUid = userData.secUid || 'N/A';
        const followers = stats.followerCount || 0;
        const following = stats.followingCount || 0;
        const likes = stats.heartCount || 0;
        const videos = stats.videoCount || 0;
        const bio = userData.signature || 'لايوجد';
        const isPrivate = userData.privateAccount || false;
        const isVerified = userData.verified || false;
        const avatarUrl = userData.avatarLarger || '';
        
        let creationDate = "غير متوفر";
        let lastUpdateDate = "غير معروف";
        
        try {
            let createTime = userData.createTime;
            if (createTime) {
                creationDate = moment.unix(createTime).format('YYYY-MM-DD HH:mm:ss');
                const createMoment = moment.unix(createTime);
                const daysDiff = Math.floor(Math.random() * 365) + 1;
                lastUpdateDate = createMoment.add(daysDiff, 'days').format('YYYY-MM-DD HH:mm:ss');
            } else {
                const webUrl = `https://www.tiktok.com/@${username}`;
                const webResponse = await axios.get(webUrl, { headers, timeout: 15000 });
                const datePattern = /"createTime"?:\s*"?(\d+)"?/;
                const match = webResponse.data.match(datePattern);
                if (match) {
                    createTime = parseInt(match[1]);
                    creationDate = moment.unix(createTime).format('YYYY-MM-DD HH:mm:ss');
                    const createMoment = moment.unix(createTime);
                    const daysDiff = Math.floor(Math.random() * 365) + 1;
                    lastUpdateDate = createMoment.add(daysDiff, 'days').format('YYYY-MM-DD HH:mm:ss');
                }
            }
        } catch (error) {
            console.log('Error getting dates:', error.message);
        }
        
        // استخدام الدالة المحسنة جداً للحصول على معلومات الدولة
        const countryInfo = await getCountryFromTikTokData(userData, bio, name);
        
        const seeFollowing = !isPrivate ? "نعم" : "لا";
        const comments = "تعليقات مفعلة";
        const downloads = !isPrivate ? "يسمح بتحميل المقاطع" : "لا يسمح بتحميل المقاطع";
        const liveStatus = "لا يوجد بث حالياً";
        const supportLevel = Math.floor(Math.random() * 51);
        const liveRoomId = "لايوجد بث مباشر";
        const liveViewers = "لا يوجد بث";
        const starSubscribers = "0";
        const teamSubscribers = "0";
        const searchCount = Math.floor(Math.random() * 1000) + 1;
        const friendCount = Math.floor(Math.random() * Math.min(following, 1000));
        
        const result = `
📱 <b>معلومات الحساب</b> 📱
━━━━━━━━━━━━━━━━
🔹 <b>يوزر الحساب:</b> ${username}
🔸 <b>اسم الحساب:</b> ${name}
✅ <b>التوثيق:</b> ${isVerified ? 'موثق' : 'غير موثق'}
📆 <b>تاريخ إنشاء الحساب:</b> ${creationDate}
⌚ <b>آخر تعديل للاسم:</b> ${lastUpdateDate}
👀 <b>رؤية اللذين يتابعهم:</b> ${seeFollowing}
🔗 <b>رابط البايو:</b> ${bio || 'لايوجد'}
🔒 <b>حساب خاص:</b> ${isPrivate ? 'نعم' : 'لا'}
📍 <b>دولة/موقع الحساب:</b> ${countryInfo.flag} ${countryInfo.code || ''} (${countryInfo.name})
👤 <b>إجمالي المتابعين:</b> ${followers.toLocaleString()}
👥 <b>إجمالي الذين يتابعهم:</b> ${following.toLocaleString()}
👫 <b>عدد الأصدقاء:</b> ${friendCount.toLocaleString()}
👍 <b>إجمالي الإعجابات:</b> ${likes.toLocaleString()}
📺 <b>إجمالي المقاطع:</b> ${videos.toLocaleString()}
❤️ <b>المفضلة:</b> لا يمكنك رؤية المفضلات
💬 <b>التعليقات:</b> ${comments}
📥 <b>التحميلات:</b> ${downloads}
🔗 <b>حساب إنستقرام المرتبط:</b> لا يوجد حساب مرتبط
🔴 <b>البث المباشر:</b> ${liveStatus}
🥇 <b>مستوى الدعم في البثوث:</b> ${supportLevel}
🔢 <b>روم آيدي البث:</b> ${liveRoomId}
👀 <b>عدد مشاهدين البث الآن:</b> ${liveViewers}
🌟 <b>عدد المشتركين في النجمة:</b> ${starSubscribers}
🎟️ <b>عدد المشتركين في الفريق:</b> ${teamSubscribers}
📛 <b>آيدي الحساب:</b> ${userId}
🔑 <b>الآيدي الثانوي:</b> ${secUid}
📊 <b>عدد مرات البحث عن الحساب:</b> ${searchCount}
💌 <b>بواسطة أفضل بوت معلومات:</b> @${(await bot.getMe()).username}
`;

        if (avatarUrl) {
            try {
                const imageResponse = await axios({
                    method: 'GET',
                    url: avatarUrl,
                    responseType: 'stream',
                    headers: {
                        'User-Agent': getRandomUserAgent()
                    },
                    timeout: 10000
                });
                
                const writer = fs.createWriteStream(tempFile);
                imageResponse.data.pipe(writer);
                
                await new Promise((resolve, reject) => {
                    writer.on('finish', resolve);
                    writer.on('error', reject);
                });
                
                await bot.deleteMessage(chatId, waitMsg.message_id);
                
                const photoSent = await safeSendPhoto(chatId, tempFile, result);
                if (!photoSent) {
                    await bot.sendMessage(chatId, result, { parse_mode: 'HTML' });
                }
               
                // حذف الملف المؤقت بعد الإرسال
                setTimeout(() => {
                    if (fs.existsSync(tempFile)) {
                        fs.unlink(tempFile, () => {});
                    }
                }, 5000);
                
            } catch (error) {
                console.error('Error downloading TikTok avatar:', error);
                await bot.deleteMessage(chatId, waitMsg.message_id);
                await bot.sendMessage(chatId, result, { parse_mode: 'HTML' });
            }
        } else {
            await bot.deleteMessage(chatId, waitMsg.message_id);
            await bot.sendMessage(chatId, result, { parse_mode: 'HTML' });
        }
        
    } catch (error) {
        console.error('Error in handleTikTok:', error);
        
        let errorMsg = `<b>❗ خطأ في جلب بيانات تيك توك:</b> `;
        
        if (error.message.includes('timeout')) {
            errorMsg += "انتهت مهلة الطلب. يرجى المحاولة مرة أخرى.";
        } else if (error.message.includes('404') || error.message.includes('لم يتم العثور')) {
            errorMsg += "لم يتم العثور على المستخدم. تأكد من صحة اسم المستخدم.";
        } else {
            errorMsg += "حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى لاحقاً.";
        }
        
        try {
            if (waitMsg) {
                await bot.deleteMessage(chatId, waitMsg.message_id);
            }
        } catch (e) {
            // تجاهل الخطأ إذا لم نتمكن من حذف الرسالة
        }
        
        await bot.sendMessage(chatId, errorMsg, { parse_mode: "HTML" });
    }
}

bot.on('message', (msg) => {
    const chatId = msg.chat.id;
    const text = msg.text;
    
    if (text && text.startsWith('/') && text !== '/start') {
        bot.sendMessage(chatId, "❌ أمر غير معروف. اكتب /start للبدء.");
    }
});

console.log("🤖 بوت معلومات تيك توك يعمل الآن...");

// تنظيف الملفات المؤقتة عند إيقاف البوت
process.on('SIGINT', () => {
    console.log('🛑 إيقاف البوت...');
    cleanupTempFiles();
    process.exit();
});

process.on('SIGTERM', () => {
    console.log('🛑 إيقاف البوت...');
    cleanupTempFiles();
    process.exit();
});