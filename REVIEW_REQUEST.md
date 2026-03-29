# Code Review Request

## Code to Review

**File:** `crypto-news-cli/index.js`
**Language:** JavaScript (Node.js)
**Purpose:** CLI tool to fetch and summarize crypto news from RSS feeds

## Code

```javascript
#!/usr/bin/env node
/**
 * Crypto News CLI
 * Fetches and summarizes crypto news from multiple sources
 * Uses Claude for summarization
 */

const axios = require('axios');
const { execSync } = require('child_process');

const NEWS_SOURCES = [
    { name: 'CoinDesk', rss: 'https://coindesk.com/arc/outboundfeeds/rss/' },
    { name: 'Cointelegraph', rss: 'https://cointelegraph.com/rss' },
    { name: 'Decrypt', rss: 'https://decrypt.co/feed' }
];

async function fetchNews() {
    console.log('Fetching crypto news...\n');
    
    const articles = [];
    
    for (const source of NEWS_SOURCES) {
        try {
            const response = await axios.get(source.rss, {
                timeout: 10000,
                headers: { 'User-Agent': 'Mozilla/5.0' }
            });
            
            // Parse RSS
            const items = parseRSS(response.data);
            articles.push(...items.slice(0, 3).map(item => ({
                ...item,
                source: source.name
            })));
            
        } catch (err) {
            console.error(`Failed to fetch ${source.name}:`, err.message);
        }
    }
    
    return articles;
}

function parseRSS(xml) {
    const items = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/g;
    
    let match;
    while ((match = itemRegex.exec(xml)) !== null) {
        const title = extractField(match[1], 'title');
        const link = extractField(match[1], 'link');
        const desc = extractField(match[1], 'description');
        
        if (title) {
            items.push({ title, link, description: desc });
        }
    }
    
    return items;
}

function extractField(xml, field) {
    const match = xml.match(new RegExp(`<${field}>([\s\S]*?)<\/${field}>`));
    return match ? match[1].replace(/<!\[CDATA\[/g, '').replace(/\]\]>/g, '').trim() : '';
}

async function summarizeWithClaude(text) {
    // This would call Claude API - placeholder for now
    return text.substring(0, 200) + '...';
}

async function main() {
    const articles = await fetchNews();
    
    console.log(`Found ${articles.length} articles\n`);
    console.log('='.repeat(60));
    
    for (const article of articles) {
        console.log(`\n📰 ${article.source}`);
        console.log(`Title: ${article.title}`);
        console.log(`Link: ${article.link}`);
        
        if (article.description) {
            const summary = await summarizeWithClaude(article.description);
            console.log(`Summary: ${summary}`);
        }
        
        console.log('-'.repeat(60));
    }
}

main().catch(console.error);
```

## Review Focus

Please review for:
1. Code quality and best practices
2. Error handling
3. Security issues
4. Performance concerns
5. Missing features that would be valuable
6. Any bugs or edge cases

Provide specific recommendations with code examples where helpful.
