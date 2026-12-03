import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

// Load .env credentials
function loadEnv() {
  const envPath = path.resolve('.env');
  if (!fs.existsSync(envPath)) {
    console.error('❌ Error: .env file not found.');
    process.exit(1);
  }

  const env = fs.readFileSync(envPath, 'utf8');
  const tokenMatch = env.match(/CLOUDFLARE_API_TOKEN\s*=\s*(.*)/);
  const accMatch = env.match(/CLOUDFLARE_ACCOUNT_ID\s*=\s*(.*)/);

  if (!tokenMatch || !accMatch) {
    console.error('❌ Error: Missing CLOUDFLARE_API_TOKEN or CLOUDFLARE_ACCOUNT_ID in .env');
    process.exit(1);
  }

  return {
    token: tokenMatch[1].trim(),
    accountId: accMatch[1].trim()
  };
}

const { token, accountId } = loadEnv();
const API_BASE = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run`;

async function callModel(model, body) {
  const res = await fetch(`${API_BASE}/${model}`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Cloudflare API Error (${res.status}): ${errorText}`);
  }

  return res;
}

// 1. Text Generation with Llama 3.1
async function generateText(prompt, systemPrompt = '') {
  const messages = [];
  if (systemPrompt) {
    messages.push({ role: 'system', content: systemPrompt });
  }
  messages.push({ role: 'user', content: prompt });

  const res = await callModel('@cf/meta/llama-3.1-8b-instruct', { messages });
  const data = await res.json();
  return data.result?.response || 'No response';
}

// 2. Image Generation with FLUX.1-schnell
async function generateImage(prompt) {
  const res = await callModel('@cf/black-forest-labs/flux-1-schnell', { prompt });
  const data = await res.json();
  if (data.result?.image) {
    return Buffer.from(data.result.image, 'base64');
  }
  throw new Error('Image data not returned in response.');
}

// Main Interactive CLI Loop
async function main() {
  const rl = readline.createInterface({ input, output });

  console.log('\n======================================================');
  console.log('⚡  CLOUDFLARE WORKERS AI - INTERACTIVE SUITE');
  console.log('======================================================');
  console.log('Connected to Cloudflare Global Edge GPU Network\n');

  while (true) {
    console.log('Choose an action:');
    console.log('  [1] 🎨 Generate Image (FLUX.1-schnell)');
    console.log('  [2] 💬 Chat with AI (Meta Llama 3.1 8B)');
    console.log('  [3] 🔐 Memorable Passphrase Generator');
    console.log('  [4] 🛡️  Phishing / Domain Safety Checker');
    console.log('  [5] 🚪 Exit');

    const choice = (await rl.question('\nEnter option (1-5): ')).trim();

    if (choice === '5' || choice.toLowerCase() === 'exit') {
      console.log('\n👋 Goodbye!');
      rl.close();
      break;
    }

    try {
      if (choice === '1') {
        const prompt = await rl.question('\n🎨 Enter image description (e.g. "a futuristic neon cyber city at night"): ');
        if (!prompt.trim()) {
          console.log('Prompt cannot be empty.');
          continue;
        }

        console.log('\n⏳ Generating high-definition image on Cloudflare edge...');
        const startTime = Date.now();
        const imageBuffer = await generateImage(prompt.trim());
        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

        const filename = `generated-image-${Date.now()}.png`;
        const outPath = path.resolve(filename);
        fs.writeFileSync(outPath, imageBuffer);

        console.log(`✅ Success in ${elapsed}s!`);
        console.log(`📁 Saved to: ${outPath}\n`);
      } else if (choice === '2') {
        const query = await rl.question('\n💬 Ask Llama anything: ');
        if (!query.trim()) continue;

        console.log('\n⏳ Thinking...');
        const reply = await generateText(query.trim());
        console.log(`\n🤖 Llama 3.1:\n${reply.trim()}\n`);
      } else if (choice === '3') {
        const theme = await rl.question('\n🔐 Enter a theme for passphrases (or press Enter for random): ');
        const userPrompt = theme.trim()
          ? `Generate 3 memorable, high-entropy 5-word passphrases based on the theme "${theme.trim()}". For each, explain the mnemonic story in one sentence.`
          : 'Generate 3 memorable, high-entropy 5-word passphrases with random distinct words. For each, explain the mnemonic story in one sentence.';

        console.log('\n⏳ Creating secure passphrases...');
        const reply = await generateText(userPrompt, 'You are a cybersecurity expert who generates strong, memorable passphrases with vivid mnemonic associations.');
        console.log(`\n🔑 Passphrase Suggestions:\n${reply.trim()}\n`);
      } else if (choice === '4') {
        const domain = await rl.question('\n🛡️  Enter a domain or URL to inspect (e.g. "https://paypa1-login.com"): ');
        if (!domain.trim()) continue;

        console.log('\n⏳ Inspecting URL for threats & spoofing...');
        const reply = await generateText(
          `Analyze this domain/URL for security risks, typosquatting, brand spoofing, or phishing indicators: "${domain.trim()}". Give a concise risk verdict (SAFE, SUSPICIOUS, or DANGEROUS) and bullet points explaining why.`,
          'You are a web security analyzer specialized in detecting deceptive domains, homograph attacks, and phishing.'
        );
        console.log(`\n🛡️  Security Report:\n${reply.trim()}\n`);
      } else {
        console.log('Invalid option. Please enter 1, 2, 3, 4, or 5.\n');
      }
    } catch (err) {
      console.error(`\n❌ Error: ${err.message}\n`);
    }
  }
}

main();
