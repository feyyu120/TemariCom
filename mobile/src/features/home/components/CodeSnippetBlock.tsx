import React from 'react';
import { Platform, Text, View } from 'react-native';
import { CodeSnippet } from '../types';

interface CodeSnippetBlockProps {
  snippet: CodeSnippet;
}

export const CodeSnippetBlock: React.FC<CodeSnippetBlockProps> = ({ snippet }) => {
  const monoFont = Platform.select({
    ios: 'Menlo',
    android: 'monospace',
    default: 'monospace',
  });

  // Highlight Go Fiber code specifically for post-1, or render line-by-line
  const renderGoSnippet = () => {
    return (
      <Text style={{ fontFamily: monoFont }} className="text-[12px] leading-5 text-gray-300">
        <Text style={{ color: '#79C0FF' }}>app</Text> <Text style={{ color: '#F2F3F5' }}>:=</Text>{' '}
        <Text style={{ color: '#79C0FF' }}>fiber</Text>.<Text style={{ color: '#D2A8FF' }}>New</Text>()
        {'\n'}
        <Text style={{ color: '#79C0FF' }}>app</Text>.<Text style={{ color: '#D2A8FF' }}>Get</Text>(
        <Text style={{ color: '#FFA657' }}>{'"/api/hello"'}</Text>,{' '}
        <Text style={{ color: '#FF7B72' }}>func</Text>(<Text style={{ color: '#79C0FF' }}>c</Text> *
        <Text style={{ color: '#79C0FF' }}>fiber</Text>.<Text style={{ color: '#79C0FF' }}>Ctx</Text>){' '}
        <Text style={{ color: '#FF7B72' }}>error</Text> {'{\n'}
        {'    '}
        <Text style={{ color: '#FF7B72' }}>return</Text> <Text style={{ color: '#79C0FF' }}>c</Text>.
        <Text style={{ color: '#D2A8FF' }}>JSON</Text>(<Text style={{ color: '#79C0FF' }}>fiber</Text>.
        <Text style={{ color: '#D2A8FF' }}>Map</Text>
        {'{\n'}
        {'        '}
        <Text style={{ color: '#FFA657' }}>{'"message"'}</Text>: <Text style={{ color: '#FFA657' }}>{'"Hello TemariCom!"'}</Text>
        {'\n    }'})
        {'\n}\n'}
        <Text style={{ color: '#79C0FF' }}>app</Text>.<Text style={{ color: '#D2A8FF' }}>Listen</Text>(
        <Text style={{ color: '#FFA657' }}>{'":8080"'}</Text>)
      </Text>
    );
  };

  const isGoFiber =
    snippet.language === 'go' && snippet.code.includes('fiber.New()');

  return (
    <View className="my-3 overflow-hidden rounded-xl border border-[#21262D] bg-[#0D1117] p-3.5">
      {isGoFiber ? (
        renderGoSnippet()
      ) : (
        <Text
          style={{ fontFamily: monoFont }}
          className="text-[12px] leading-5 text-gray-200"
        >
          {snippet.code}
        </Text>
      )}
    </View>
  );
};

export default React.memo(CodeSnippetBlock);

