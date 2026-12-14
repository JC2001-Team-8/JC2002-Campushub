import java.nio.file.*;
import java.util.*;
import javax.tools.*;
import com.sun.source.util.JavacTask;
public class JavaSyntaxCheck {
 public static void main(String[] args)throws Exception{
  JavaCompiler compiler=ToolProvider.getSystemJavaCompiler();DiagnosticCollector<JavaFileObject> diagnostics=new DiagnosticCollector<>();
  try(StandardJavaFileManager files=compiler.getStandardFileManager(diagnostics,null,java.nio.charset.StandardCharsets.UTF_8)){
   List<Path> paths=new ArrayList<>();try(java.util.stream.Stream<Path> s=Files.walk(Paths.get(args[0]))){s.filter(p->p.toString().endsWith(".java")).forEach(paths::add);}
   JavacTask task=(JavacTask)compiler.getTask(null,files,diagnostics,Arrays.asList("-proc:none","--release","11"),null,files.getJavaFileObjectsFromPaths(paths));task.parse();
   int errors=0;for(Diagnostic<?> d:diagnostics.getDiagnostics())if(d.getKind()==Diagnostic.Kind.ERROR){System.out.println(d);errors++;}
   System.out.println("Parsed "+paths.size()+" Java files as Java 11; syntax errors: "+errors);if(errors>0)System.exit(1);
  }
 }
}
