require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const app = express();
const port = process.env.PORT || 3001;

// Check if API key is loaded
if (!process.env.GEMINI_API_KEY) {
  console.error('❌ GEMINI_API_KEY not found in environment variables');
  console.log('Please create a .env file with your Gemini API key');
  process.exit(1);
}

console.log('✅ API key loaded successfully');
console.log('🔑 API key starts with:', process.env.GEMINI_API_KEY.substring(0, 10) + '...');

// Initialize Gemini client with securely loaded API key
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Middleware
app.use(express.json());
app.use(cors()); // Allow all origins for local testing

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'Server is running', 
    timestamp: new Date().toISOString(),
    apiKeyLoaded: !!process.env.GEMINI_API_KEY,
    apiKeyPrefix: process.env.GEMINI_API_KEY.substring(0, 10) + '...'
  });
});

// Test endpoint to list available models and test connection
app.get('/test-api', async (req, res) => {
  try {
    console.log('🧪 Testing Gemini API connection...');
    
    // Try the most basic model names first
    const modelNames = [
      'gemini-pro',
      'gemini-1.5-flash',
      'gemini-1.5-pro',
      'models/gemini-pro',
      'models/gemini-1.5-flash',
      'models/gemini-1.5-pro'
    ];
    
    for (const modelName of modelNames) {
      try {
        console.log(`🔍 Trying model: ${modelName}`);
        const model = genAI.getGenerativeModel({ 
          model: modelName,
          generationConfig: {
            temperature: 0.7,
            topK: 1,
            topP: 1,
            maxOutputTokens: 2048,
          }
        });
        
        const result = await model.generateContent('Hello, can you respond with a simple greeting?');
        const response = await result.response;
        const text = response.text();
        
        console.log(`✅ Model ${modelName} works!`);
        return res.json({ 
          success: true, 
          message: 'API connection working', 
          workingModel: modelName,
          response: text 
        });
      } catch (error) {
        console.log(`❌ Model ${modelName} failed:`, error.message);
        continue;
      }
    }
    
    // If all specific models fail, try to list available models
    try {
      console.log('🔍 Attempting to list available models...');
      const models = await genAI.listModels();
      const modelList = models.map(model => model.name);
      console.log('📋 Available models:', modelList);
      
      return res.json({ 
        success: false, 
        message: 'No working model found, but API key is valid',
        availableModels: modelList,
        suggestion: 'Try one of the available models listed above'
      });
    } catch (listError) {
      console.log('❌ Could not list models:', listError.message);
    }
    
    throw new Error('All model attempts failed - please check your API key and region');
    
  } catch (error) {
    console.error('❌ API test failed:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message,
      details: error.toString(),
      suggestion: 'Please check: 1) Get API key from https://aistudio.google.com/app/apikey, 2) Ensure Gemini API is available in your region, 3) Make sure the API key has proper permissions'
    });
  }
});

// POST /ask route
app.post('/ask', async (req, res) => {
  try {
    const { question } = req.body;

    if (!question) {
      console.log('❌ No question provided');
      return res.status(400).json({ error: 'Question is required' });
    }

    console.log('📝 Received question:', question);

    // Use the current available model name
    const model = genAI.getGenerativeModel({ 
      model: 'gemini-1.5-flash',
      generationConfig: {
        temperature: 0.7,
        topK: 1,
        topP: 1,
        maxOutputTokens: 2048,
      }
    });

    console.log('🤖 Calling Gemini API with gemini-1.5-flash...');

    const result = await model.generateContent(question);
    const response = await result.response;
    const text = response.text();

    console.log('✅ Gemini response received successfully');
    console.log('📤 Response length:', text.length, 'characters');

    res.status(200).json({ answer: text });

  } catch (error) {
    console.error('❌ Error details:', error);
    
    // More specific error handling
    if (error.message && error.message.includes('API_KEY_INVALID')) {
      res.status(500).json({ error: 'Invalid API key. Please check your Gemini API key.' });
    } else if (error.message && error.message.includes('PERMISSION_DENIED')) {
      res.status(500).json({ error: 'Permission denied. Please check your API key permissions.' });
    } else if (error.message && error.message.includes('QUOTA_EXCEEDED')) {
      res.status(500).json({ error: 'API quota exceeded. Please try again later.' });
    } else if (error.message && error.message.includes('not found')) {
      res.status(500).json({ error: 'Model not found. The API model may have been updated.' });
    } else {
      res.status(500).json({ error: `Internal server error: ${error.message}` });
    }
  }
});

// Function to find available port
function findAvailablePort(startPort) {
  return new Promise((resolve, reject) => {
    const server = require('net').createServer();
    server.listen(startPort, (err) => {
      if (err) {
        server.close();
        findAvailablePort(startPort + 1).then(resolve).catch(reject);
      } else {
        const port = server.address().port;
        server.close();
        resolve(port);
      }
    });
  });
}

// Start server with available port
async function startServer() {
  try {
    const availablePort = await findAvailablePort(port);
    
    const server = app.listen(availablePort, () => {
      console.log(`✅ Server running at http://localhost:${availablePort}`);
      console.log(`✅ Health check: http://localhost:${availablePort}/health`);
      console.log(`🧪 API test: http://localhost:${availablePort}/test-api`);
      console.log(`✅ API endpoint: http://localhost:${availablePort}/ask`);
    });

    server.on('error', (err) => {
      console.error('❌ Server error:', err);
      process.exit(1);
    });

  } catch (error) {
    console.error('❌ Could not find available port:', error);
    process.exit(1);
  }
}

// Start the server
startServer();