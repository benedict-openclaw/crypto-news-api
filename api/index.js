const axios = require('axios');

const NEWS_SOURCES = [
    { name: 'CoinDesk', rss: 'https://coindesk.com/arc/outboundfeeds/rss/' },
    { name: 'Cointelegraph', rss: 'https://cointelegraph.com/rss' },
    { name: 'Decrypt', rss: 'https://decrypt.co/feed' }
];

// Simple in-memory cache
let cache = { data: null, timestamp: 0 };
const CACHE_TTL = 5 * 60 * 1000;

function extractField(xml, field) {
    const escaped = field.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`<${escaped}[\\s\\S]*?>([\\s\\S]*?)<\\/${escaped}>`);
    const match = xml.match(regex);
    if (!match) return '';
    return match[1]
        .replace(/<!\[CDATA\[/g, '')
        .replace(/\]\]>/g, '')
        .replace(/<[^>]+>/g, '')
        .trim();
}

function cleanText(text) {
    if (!text) return '';
    return text
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'");
}

function parseRSS(xml, sourceName) {
    const items = [];
    const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
    
    for (const itemXml of itemMatches.slice(0, 5)) {
        const title = extractField(itemXml, 'title');
        const link = extractField(itemXml, 'link');
        const desc = extractField(itemXml, 'description');
        const pubDate = extractField(itemXml, 'pubDate');
        
        if (title && link) {
            items.push({
                title: cleanText(title),
                link: cleanText(link),
                description: cleanText(desc).substring(0, 300),
                source: sourceName,
                pubDate: pubDate,
                fetchedAt: new Date().toISOString()
            });
        }
    }
    return items;
}

async function fetchNews() {
    if (cache.data && (Date.now() - cache.timestamp) < CACHE_TTL) {
        return cache.data;
    }
    
    const articles = [];
    
    for (const source of NEWS_SOURCES) {
        try {
            const response = await axios.get(source.rss, {
                timeout: 10000,
                headers: { 'User-Agent': 'Mozilla/5.0 (compatible; CryptoNewsBot/1.0)' }
            });
            const items = parseRSS(response.data, source.name);
            articles.push(...items);
        } catch (err) {
            console.error(`Failed ${source.name}:`, err.message);
        }
    }
    
    articles.sort((a, b) => new Date(b.pubDate || 0) - new Date(a.pubDate || 0));
    cache = { data: articles, timestamp: Date.now() };
    return articles;
}

module.exports = async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', 'application/json');
    
    try {
        const articles = await fetchNews();
        res.status(200).json({
            success: true,
            count: articles.length,
            articles: articles
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
};
