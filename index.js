#!/usr/bin/env node
/**
 * Crypto News API
 * Fetches and summarizes crypto news from multiple sources
 * Deployed as a serverless API for cross-device access
 */

const axios = require('axios');
const http = require('http');
const url = require('url');

const NEWS_SOURCES = [
    { name: 'CoinDesk', rss: 'https://coindesk.com/arc/outboundfeeds/rss/' },
    { name: 'Cointelegraph', rss: 'https://cointelegraph.com/rss' },
    { name: 'Decrypt', rss: 'https://decrypt.co/feed' }
];

// Cache for 5 minutes
let cache = {
    data: null,
    timestamp: 0
};
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

async function fetchNews() {
    // Return cached data if fresh
    if (cache.data && (Date.now() - cache.timestamp) < CACHE_TTL) {
        console.log('Returning cached data');
        return cache.data;
    }
    
    console.log('Fetching crypto news...');
    const articles = [];
    
    for (const source of NEWS_SOURCES) {
        try {
            // Rate limiting - wait 1s between requests
            if (articles.length > 0) {
                await new Promise(r => setTimeout(r, 1000));
            }
            
            const response = await axios.get(source.rss, {
                timeout: 10000,
                headers: { 
                    'User-Agent': 'Mozilla/5.0 (compatible; CryptoNewsBot/1.0)'
                },
                maxRedirects: 5
            });
            
            const items = parseRSS(response.data, source.name);
            articles.push(...items.slice(0, 5)); // Top 5 per source
            
        } catch (err) {
            console.error(`Failed to fetch ${source.name}:`, err.message);
            // Continue with other sources
        }
    }
    
    // Sort by date (newest first) if pubDate available
    articles.sort((a, b) => new Date(b.pubDate || 0) - new Date(a.pubDate || 0));
    
    // Update cache
    cache = {
        data: articles,
        timestamp: Date.now()
    };
    
    return articles;
}

function parseRSS(xml, sourceName) {
    const items = [];
    
    // Safer regex - escape special characters
    const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
    
    for (const itemXml of itemMatches) {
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

function extractField(xml, field) {
    // Escape special regex characters in field name
    const escaped = field.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`<${escaped}[\\s\\S]*?>([\\s\\S]*?)<\\/${escaped}>`);
    const match = xml.match(regex);
    
    if (!match) return '';
    
    return match[1]
        .replace(/<!\[CDATA\[/g, '')
        .replace(/\]\]>/g, '')
        .replace(/<[^>]+>/g, '') // Strip HTML tags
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

// CLI mode
async function runCLI() {
    try {
        const articles = await fetchNews();
        
        if (articles.length === 0) {
            console.error('No articles found');
            process.exit(1);
        }
        
        console.log(`\n📰 Crypto News (${articles.length} articles)\n`);
        console.log('='.repeat(70));
        
        articles.forEach((article, i) => {
            console.log(`\n${i + 1}. ${article.title}`);
            console.log(`   Source: ${article.source}`);
            console.log(`   Link: ${article.link}`);
            if (article.description) {
                console.log(`   ${article.description.substring(0, 150)}...`);
            }
        });
        
        console.log('\n' + '='.repeat(70));
        
    } catch (err) {
        console.error('Error:', err.message);
        process.exit(1);
    }
}

// API Server mode
function startServer(port = 3001) {
    const server = http.createServer(async (req, res) => {
        const parsedUrl = url.parse(req.url, true);
        
        // CORS headers
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
        res.setHeader('Content-Type', 'application/json');
        
        if (req.method === 'OPTIONS') {
            res.writeHead(200);
            res.end();
            return;
        }
        
        if (parsedUrl.pathname === '/api/news') {
            try {
                const articles = await fetchNews();
                res.writeHead(200);
                res.end(JSON.stringify({
                    success: true,
                    count: articles.length,
                    cached: (Date.now() - cache.timestamp) < CACHE_TTL,
                    articles: articles
                }, null, 2));
            } catch (err) {
                res.writeHead(500);
                res.end(JSON.stringify({
                    success: false,
                    error: err.message
                }));
            }
        } else if (parsedUrl.pathname === '/health') {
            res.writeHead(200);
            res.end(JSON.stringify({
                status: 'ok',
                uptime: process.uptime(),
                cached: cache.data ? 'yes' : 'no'
            }));
        } else {
            res.writeHead(404);
            res.end(JSON.stringify({ error: 'Not found' }));
        }
    });
    
    server.listen(port, () => {
        console.log(`Crypto News API running on http://localhost:${port}`);
        console.log(`Endpoints:`);
        console.log(`  GET /api/news - Fetch latest crypto news`);
        console.log(`  GET /health - Health check`);
    });
    
    return server;
}

// Main entry point
const args = process.argv.slice(2);

if (args.includes('--server') || args.includes('-s')) {
    const port = args.find(arg => arg.startsWith('--port='))?.split('=')[1] || 3001;
    startServer(parseInt(port));
} else if (args.includes('--help') || args.includes('-h')) {
    console.log(`
Crypto News CLI/API

Usage:
  node index.js [options]

Options:
  --server, -s       Start API server
  --port=PORT        Server port (default: 3001)
  --help, -h         Show this help
  (no args)          Run CLI mode

Examples:
  node index.js                    # CLI output
  node index.js --server           # Start API on port 3001
  node index.js --server --port=8080  # Start API on port 8080
`);
} else {
    runCLI();
}

module.exports = { fetchNews, startServer };
